package services

import (
	"arsip-kontrol-backend/exception"
	"arsip-kontrol-backend/helper"
	"arsip-kontrol-backend/models/domain"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/repository"
	"arsip-kontrol-backend/storage"
	"context"
	"crypto/sha256"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"slices"
	"strings"
	"time"
)

type SilinkService struct {
	DB       *sql.DB
	Repo     *repository.SilinkRepository
	UnitRepo repository.UnitRepository
	Uploader storage.Uploader
}

func NewSilinkService(db *sql.DB, repo *repository.SilinkRepository, unitRepo repository.UnitRepository, uploader storage.Uploader) *SilinkService {
	return &SilinkService{DB: db, Repo: repo, UnitRepo: unitRepo, Uploader: uploader}
}

type MatrixUnitRow struct {
	Unit     domain.Unit               `json:"unit"`
	Schedule domain.ComplianceSchedule `json:"schedule"`
	Reports  []domain.ComplianceReport `json:"reports"`
	Assigned bool                      `json:"assigned"`
	// Documents diisi untuk kategori yang daftar laporannya diatur per unit
	Documents []domain.UnitDocument `json:"documents,omitempty"`
}

func DefaultDeadlinesForFrequency(year int, freq string) map[string]string {
	switch freq {
	case "Bulanan":
		// Belum ada tenggat resmi per bulan, jadi dibiarkan kosong (tidak dihitung terlambat)
		deadlines := make(map[string]string, 12)
		for m := 1; m <= 12; m++ {
			deadlines[fmt.Sprintf("B%d", m)] = ""
		}
		return deadlines
	case "Triwulan":
		return map[string]string{
			"TW I":   fmt.Sprintf("%d-03-31", year),
			"TW II":  fmt.Sprintf("%d-06-30", year),
			"TW III": fmt.Sprintf("%d-09-30", year),
			"TW IV":  fmt.Sprintf("%d-12-31", year),
		}
	case "Semester":
		return map[string]string{
			"SMT I":  fmt.Sprintf("%d-06-30", year),
			"SMT II": fmt.Sprintf("%d-12-31", year),
		}
	default:
		return map[string]string{
			"TAHUNAN": fmt.Sprintf("%d-12-31", year),
		}
	}
}

func DefaultFrequencyForCategory(category string) string {
	switch category {
	case "sampah_b3":
		return "Triwulan"
	case "checklist_tps":
		return "Semester"
	case "neraca_limbah":
		return "Bulanan"
	default:
		return "Tahunan"
	}
}

// findMatrixReports mengambil laporan suatu kategori dari tabel tempat laporan itu disimpan.
// Neraca dan checklist TPS diisi per bulan di tabelnya sendiri, bukan di compliance_reports.
func (s *SilinkService) findMatrixReports(ctx context.Context, category string, year int) ([]domain.ComplianceReport, error) {
	var monthly []repository.MonthlyReport
	var err error
	switch category {
	case "neraca_limbah":
		monthly, err = s.Repo.FindMonthlyNeraca(ctx, s.DB, year)
	case "checklist_tps":
		monthly, err = s.Repo.FindMonthlyTPSChecklists(ctx, s.DB, year)
	default:
		return s.Repo.FindReports(ctx, s.DB, category, year)
	}
	if err != nil {
		return nil, err
	}

	semesters := [...]string{"SMT I", "SMT II"}
	seen := make(map[string]bool)
	reports := make([]domain.ComplianceReport, 0, len(monthly))
	for _, m := range monthly {
		if m.Month < 1 || m.Month > 12 {
			continue
		}
		periodKey := fmt.Sprintf("B%d", m.Month)
		if category == "checklist_tps" {
			periodKey = semesters[(m.Month-1)/6]
		}
		// Data lama bisa berisi beberapa bulan dalam satu semester, pakai pengajuan terakhir
		if seen[m.UnitID+periodKey] {
			continue
		}
		seen[m.UnitID+periodKey] = true
		reports = append(reports, domain.ComplianceReport{
			ID:          m.ID,
			Category:    category,
			UnitID:      m.UnitID,
			Year:        year,
			PeriodKey:   periodKey,
			Status:      m.Status,
			SubmittedBy: m.SubmittedBy,
		})
	}
	return reports, nil
}

// documentKeys berisi kategori yang cukup diunggah sekali per tahun, beserta daftar dokumennya.
var documentKeys = map[string][]string{
	"dokumen_lingkungan": {"TAHUNAN"},
	"rkl_rpl":            {"LAPORAN", "BAST"},
}

// customDocumentCategories berisi kategori yang daftar laporannya bisa diatur Master untuk setiap unit.
var customDocumentCategories = map[string]bool{
	"dokumen_lingkungan": true,
}

const (
	defaultDocumentKey  = "TAHUNAN"
	defaultDocumentName = "Dokumen Lingkungan"
	customDocumentKey   = "DOC-" // awalan kunci laporan buatan Master
)

// unitDocuments mengembalikan daftar laporan sebuah unit. Unit yang belum diatur memakai laporan bawaan.
func unitDocuments(saved map[string][]domain.UnitDocument, unitID string) []domain.UnitDocument {
	if docs := saved[unitID]; len(docs) > 0 {
		return docs
	}
	return []domain.UnitDocument{{Key: defaultDocumentKey, Name: defaultDocumentName}}
}

func findDocument(docs []domain.UnitDocument, key string) (domain.UnitDocument, bool) {
	for _, d := range docs {
		if d.Key == key {
			return d, true
		}
	}
	return domain.UnitDocument{}, false
}

// documentKeyForName membuat kunci dari nama, sehingga laporan yang dihapus lalu ditambahkan lagi
// dengan nama sama tetap terhubung ke file yang pernah diunggah.
func documentKeyForName(name string) string {
	lower := strings.ToLower(name)
	if lower == strings.ToLower(defaultDocumentName) {
		return defaultDocumentKey
	}
	return fmt.Sprintf("%s%x", customDocumentKey, sha256.Sum256([]byte(lower)))[:len(customDocumentKey)+16]
}

// UpdateUnitDocuments menyimpan daftar laporan yang ditugaskan kepada satu unit.
// Laporan yang dikeluarkan dari daftar hanya disembunyikan, file lamanya tidak dihapus.
func (s *SilinkService) UpdateUnitDocuments(ctx context.Context, category, unitID string, items []request.UnitDocumentItem) ([]domain.UnitDocument, error) {
	if !customDocumentCategories[category] {
		return nil, exception.NewBadRequestError("Daftar laporan pada kategori ini tidak dapat diatur")
	}
	if _, err := s.UnitRepo.FindByID(ctx, s.DB, unitID); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, exception.NewNotFoundError("Unit tidak ditemukan")
		}
		return nil, err
	}
	if len(items) == 0 {
		return nil, exception.NewBadRequestError("Isi minimal 1 laporan")
	}
	if len(items) > 30 {
		return nil, exception.NewBadRequestError("Maksimal 30 laporan untuk setiap unit")
	}
	saved, err := s.Repo.FindUnitDocuments(ctx, s.DB, category)
	if err != nil {
		return nil, err
	}
	current := unitDocuments(saved, unitID)

	docs := make([]domain.UnitDocument, len(items))
	names := make(map[string]bool, len(items))
	used := make(map[string]bool, len(items))
	// Laporan yang sudah ada mempertahankan kuncinya walau namanya diubah
	for i, item := range items {
		name := strings.Join(strings.Fields(item.Name), " ")
		if name == "" {
			return nil, exception.NewBadRequestError("Nama laporan wajib diisi")
		}
		if len([]rune(name)) > 120 {
			return nil, exception.NewBadRequestError("Nama laporan maksimal 120 karakter")
		}
		if names[strings.ToLower(name)] {
			return nil, exception.NewBadRequestError(fmt.Sprintf("Nama laporan \"%s\" tidak boleh ganda", name))
		}
		names[strings.ToLower(name)] = true
		docs[i].Name = name
		if _, ok := findDocument(current, item.Key); ok && !used[item.Key] {
			docs[i].Key = item.Key
			used[item.Key] = true
		}
	}
	for i := range docs {
		if docs[i].Key != "" {
			continue
		}
		key := documentKeyForName(docs[i].Name)
		for n := 2; used[key]; n++ {
			key = documentKeyForName(fmt.Sprintf("%s#%d", docs[i].Name, n))
		}
		docs[i].Key = key
		used[key] = true
	}
	if err := s.Repo.UpsertUnitDocuments(ctx, s.DB, category, unitID, docs); err != nil {
		return nil, err
	}
	return docs, nil
}

func defaultDeadlines(category string, year int) map[string]string {
	keys, ok := documentKeys[category]
	if !ok {
		return DefaultDeadlinesForFrequency(year, DefaultFrequencyForCategory(category))
	}
	deadlines := make(map[string]string, len(keys))
	for _, k := range keys {
		deadlines[k] = fmt.Sprintf("%d-12-31", year)
	}
	return deadlines
}

// normalizeDeadlines membuang periode lama (SMT/TW) dari kategori yang diunggah sekali per tahun.
func normalizeDeadlines(category string, year int, current map[string]string) map[string]string {
	if _, ok := documentKeys[category]; !ok {
		return current
	}
	deadlines := defaultDeadlines(category, year)
	for k := range deadlines {
		if current[k] != "" {
			deadlines[k] = current[k]
		}
	}
	return deadlines
}

// normalizeReports memetakan laporan lama per periode ke dokumen pertama dan menyisakan
// unggahan terakhir untuk setiap unit dan dokumen.
func normalizeReports(category string, reports []domain.ComplianceReport) []domain.ComplianceReport {
	keys, ok := documentKeys[category]
	if !ok || durationCategories[category] {
		return reports
	}
	index := make(map[string]int)
	result := make([]domain.ComplianceReport, 0, len(reports))
	for _, rp := range reports {
		isCustom := customDocumentCategories[category] && strings.HasPrefix(rp.PeriodKey, customDocumentKey)
		if !isCustom && !slices.Contains(keys, rp.PeriodKey) {
			rp.PeriodKey = keys[0]
		}
		id := rp.UnitID + "|" + rp.PeriodKey
		if i, exists := index[id]; exists {
			if rp.SubmittedAt.After(result[i].SubmittedAt) {
				result[i] = rp
			}
			continue
		}
		index[id] = len(result)
		result = append(result, rp)
	}
	return result
}

// durationCategories berisi kategori dokumen yang durasinya (triwulan/semester/tahunan) diatur per unit.
// Kunci periodenya "TW I|LAPORAN" atau "SMT I|LAPORAN", sedangkan durasi tahunan cukup "LAPORAN".
var durationCategories = map[string]bool{
	"rkl_rpl": true,
}

// durationDeadlines mengembalikan tenggat bawaan setiap dokumen untuk durasi yang dipilih.
func durationDeadlines(category string, year int, freq string) map[string]string {
	if freq != "Semester" && freq != "Triwulan" {
		return defaultDeadlines(category, year)
	}
	deadlines := make(map[string]string)
	for period, date := range DefaultDeadlinesForFrequency(year, freq) {
		for _, doc := range documentKeys[category] {
			deadlines[period+"|"+doc] = date
		}
	}
	return deadlines
}

// durationSchedule membaca durasi dan tenggat unit. Jadwal lama (sebelum ada dokumen per durasi)
// tidak memakai kunci "|", jadi tetap dianggap tahunan.
func durationSchedule(category string, year int, saved domain.ComplianceSchedule) (string, map[string]string) {
	freq := "Tahunan"
	for k := range saved.Deadlines {
		if strings.Contains(k, "|") {
			freq = saved.Frequency
			break
		}
	}
	deadlines := durationDeadlines(category, year, freq)
	for k := range deadlines {
		if saved.Deadlines[k] != "" {
			deadlines[k] = saved.Deadlines[k]
		}
	}
	return freq, deadlines
}

// durationReports menyaring laporan satu unit sesuai durasinya. Laporan dari durasi lain disembunyikan
// (tidak dihapus). Laporan lama per periode tanpa jenis dokumen dianggap sebagai dokumen pertama.
func durationReports(category, freq string, deadlines map[string]string, reports []domain.ComplianceReport) []domain.ComplianceReport {
	docs := documentKeys[category]
	index := make(map[string]int)
	result := make([]domain.ComplianceReport, 0, len(reports))
	for _, rp := range reports {
		if _, ok := deadlines[rp.PeriodKey]; !ok {
			if strings.Contains(rp.PeriodKey, "|") || slices.Contains(docs, rp.PeriodKey) {
				continue
			}
			if freq == "Tahunan" {
				rp.PeriodKey = docs[0]
			} else {
				rp.PeriodKey += "|" + docs[0]
			}
			if _, ok := deadlines[rp.PeriodKey]; !ok {
				continue
			}
		}
		if i, exists := index[rp.PeriodKey]; exists {
			if rp.SubmittedAt.After(result[i].SubmittedAt) {
				result[i] = rp
			}
			continue
		}
		index[rp.PeriodKey] = len(result)
		result = append(result, rp)
	}
	return result
}

// ensureFillUnit memastikan admin dan verifikator hanya mengisi laporan unitnya sendiri atau unit di bawahnya.
func ensureFillUnit(ctx context.Context, db *sql.DB, unitRepo repository.UnitRepository, currentUser *helper.JWTClaims, unitID string) error {
	if currentUser.Role == "master" {
		return nil
	}
	allowed, err := accountCoversUnit(ctx, db, unitRepo, currentUser, unitID)
	if err != nil {
		return err
	}
	if !allowed {
		return exception.NewForbiddenError("Anda hanya dapat mengunggah laporan untuk unit Anda dan unit di bawahnya")
	}
	return nil
}

// accountCoversUnit memeriksa apakah unit pemilik laporan adalah unit akun sendiri atau unit di bawahnya.
func accountCoversUnit(ctx context.Context, db *sql.DB, unitRepo repository.UnitRepository, currentUser *helper.JWTClaims, unitID string) (bool, error) {
	if currentUser.UnitID == nil || *currentUser.UnitID == "" {
		return false, nil
	}
	if *currentUser.UnitID == unitID {
		return true, nil
	}
	units, _, err := unitRepo.FindAll(ctx, db)
	if err != nil {
		return false, err
	}
	parents := make(map[string]string, len(units))
	for _, u := range units {
		if u.ParentID != nil {
			parents[u.ID] = *u.ParentID
		}
	}
	// Telusuri ke atas, dibatasi jumlah unit agar aman bila susunan unit melingkar
	current := unitID
	for range units {
		current = parents[current]
		if current == "" {
			return false, nil
		}
		if current == *currentUser.UnitID {
			return true, nil
		}
	}
	return false, nil
}

// ensureUnitVerifier memastikan laporan hanya diverifikasi oleh Master, verifikator unit pemilik laporan,
// atau verifikator unit di atasnya.
func (s *SilinkService) ensureUnitVerifier(ctx context.Context, currentUser *helper.JWTClaims, table, id string) error {
	if currentUser.Role != "master" && currentUser.Role != "verifikator" {
		return exception.NewForbiddenError("Hanya Master atau Verifikator unit terkait yang dapat memverifikasi")
	}
	unitID, err := s.Repo.FindReportUnitID(ctx, s.DB, table, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return exception.NewNotFoundError("Laporan tidak ditemukan")
		}
		return err
	}
	if currentUser.Role == "master" {
		return nil
	}
	allowed, err := accountCoversUnit(ctx, s.DB, s.UnitRepo, currentUser, unitID)
	if err != nil {
		return err
	}
	if !allowed {
		return exception.NewForbiddenError("Anda hanya dapat memverifikasi laporan unit Anda dan unit di bawahnya")
	}
	return nil
}

func (s *SilinkService) GetMatrix(ctx context.Context, category string, year int) ([]MatrixUnitRow, error) {
	if year <= 0 {
		year = time.Now().Year()
	}
	units, _, err := s.UnitRepo.FindAll(ctx, s.DB)
	if err != nil {
		return nil, err
	}
	schedules, err := s.Repo.FindSchedules(ctx, s.DB, category, year)
	if err != nil {
		return nil, err
	}
	reports, err := s.findMatrixReports(ctx, category, year)
	if err != nil {
		return nil, err
	}

	targets, err := s.Repo.FindAssignment(ctx, s.DB, category)
	if err != nil {
		return nil, err
	}

	var savedDocuments map[string][]domain.UnitDocument
	if customDocumentCategories[category] {
		if savedDocuments, err = s.Repo.FindUnitDocuments(ctx, s.DB, category); err != nil {
			return nil, err
		}
	}

	schedByUnit := make(map[string]domain.ComplianceSchedule, len(schedules))
	for _, sc := range schedules {
		schedByUnit[sc.UnitID] = sc
	}
	reports = normalizeReports(category, reports)
	reportsByUnit := make(map[string][]domain.ComplianceReport)
	for _, rp := range reports {
		reportsByUnit[rp.UnitID] = append(reportsByUnit[rp.UnitID], rp)
	}

	rows := make([]MatrixUnitRow, 0, len(units))
	for _, u := range units {
		sc, ok := schedByUnit[u.ID]
		if !ok {
			defFreq := DefaultFrequencyForCategory(category)
			sc = domain.ComplianceSchedule{
				ID:        fmt.Sprintf("SCH-%s-%s-%d", category, u.ID, year),
				Category:  category,
				UnitID:    u.ID,
				Year:      year,
				Frequency: defFreq,
				Deadlines: defaultDeadlines(category, year),
			}
		}
		if _, isDocument := documentKeys[category]; isDocument {
			sc.Frequency = "Tahunan"
			if durationCategories[category] {
				sc.Frequency, sc.Deadlines = durationSchedule(category, year, schedByUnit[u.ID])
			} else if !customDocumentCategories[category] {
				sc.Deadlines = normalizeDeadlines(category, year, sc.Deadlines)
			}
		}
		rps := reportsByUnit[u.ID]
		if durationCategories[category] {
			rps = durationReports(category, sc.Frequency, sc.Deadlines, rps)
		}
		var docs []domain.UnitDocument
		if customDocumentCategories[category] {
			docs = unitDocuments(savedDocuments, u.ID)
			deadlines := make(map[string]string, len(docs))
			for _, d := range docs {
				deadlines[d.Key] = sc.Deadlines[d.Key]
				if deadlines[d.Key] == "" {
					deadlines[d.Key] = fmt.Sprintf("%d-12-31", year)
				}
			}
			sc.Deadlines = deadlines
			visible := make([]domain.ComplianceReport, 0, len(rps))
			for _, rp := range rps {
				if _, ok := findDocument(docs, rp.PeriodKey); ok {
					visible = append(visible, rp)
				}
			}
			rps = visible
		}
		if rps == nil {
			rps = []domain.ComplianceReport{}
		}
		assigned := isUnitAssigned(targets, u.ID)
		if !assigned {
			// Tidak ditugaskan: tanpa kewajiban periode, data lama tetap tersimpan di database
			sc.Deadlines = map[string]string{}
			rps = []domain.ComplianceReport{}
		}
		rows = append(rows, MatrixUnitRow{
			Unit:      u,
			Schedule:  sc,
			Reports:   rps,
			Assigned:  assigned,
			Documents: docs,
		})
	}
	return rows, nil
}

var assignableCategories = map[string]bool{
	"dokumen_lingkungan": true,
	"rkl_rpl":            true,
	"neraca_limbah":      true,
	"sampah_b3":          true,
	"audit_energi":       true,
	"checklist_tps":      true,
}

func isUnitAssigned(targets []string, unitID string) bool {
	for _, t := range targets {
		if t == "ALL" || t == unitID {
			return true
		}
	}
	return false
}

func (s *SilinkService) ensureAssigned(ctx context.Context, category, unitID string) error {
	targets, err := s.Repo.FindAssignment(ctx, s.DB, category)
	if err != nil {
		return err
	}
	if !isUnitAssigned(targets, unitID) {
		return exception.NewForbiddenError("Unit ini tidak mendapat tugas untuk mengisi laporan tersebut")
	}
	return nil
}

func (s *SilinkService) GetAssignment(ctx context.Context, category string) ([]string, error) {
	if !assignableCategories[category] {
		return nil, exception.NewBadRequestError("Kategori laporan tidak dikenal")
	}
	return s.Repo.FindAssignment(ctx, s.DB, category)
}

func (s *SilinkService) UpdateAssignment(ctx context.Context, category string, targetUnits []string) error {
	if !assignableCategories[category] {
		return exception.NewBadRequestError("Kategori laporan tidak dikenal")
	}
	if len(targetUnits) == 0 {
		return exception.NewBadRequestError("Pilih minimal 1 unit")
	}
	return s.Repo.UpsertAssignment(ctx, s.DB, category, targetUnits)
}

func (s *SilinkService) UpsertSchedule(ctx context.Context, req request.ComplianceScheduleUpsertRequest) (domain.ComplianceSchedule, error) {
	if req.Category == "" || req.UnitID == "" || req.Year <= 0 {
		return domain.ComplianceSchedule{}, exception.NewBadRequestError("Kategori, unit, dan tahun wajib diisi")
	}
	freq := req.Frequency
	if freq != "Tahunan" && freq != "Semester" && freq != "Triwulan" {
		freq = "Tahunan"
	}
	deadlines := req.Deadlines
	if len(deadlines) == 0 {
		deadlines = DefaultDeadlinesForFrequency(req.Year, freq)
		if _, ok := documentKeys[req.Category]; ok {
			deadlines = defaultDeadlines(req.Category, req.Year)
		}
	}
	if durationCategories[req.Category] {
		// Simpan hanya periode yang sesuai dengan durasi yang dipilih
		deadlines = durationDeadlines(req.Category, req.Year, freq)
		for k := range deadlines {
			if v := req.Deadlines[k]; v != "" {
				if _, err := time.Parse("2006-01-02", v); err != nil {
					return domain.ComplianceSchedule{}, exception.NewBadRequestError("Format tanggal tenggat tidak valid")
				}
				deadlines[k] = v
			}
		}
	}
	sc := domain.ComplianceSchedule{
		ID:        fmt.Sprintf("SCH-%s-%s-%d", req.Category, req.UnitID, req.Year),
		Category:  req.Category,
		UnitID:    req.UnitID,
		Year:      req.Year,
		Frequency: freq,
		Deadlines: deadlines,
	}
	if err := s.Repo.UpsertSchedule(ctx, s.DB, sc); err != nil {
		return domain.ComplianceSchedule{}, err
	}
	return sc, nil
}

func (s *SilinkService) uploadFile(ctx context.Context, folder string, fh *multipart.FileHeader) (storage.UploadResult, error) {
	if fh == nil {
		return storage.UploadResult{}, exception.NewBadRequestError("File wajib dipilih")
	}
	if fh.Size > 20*1024*1024 {
		return storage.UploadResult{}, exception.NewBadRequestError("Ukuran file maksimal 20 MB")
	}
	f, err := fh.Open()
	if err != nil {
		return storage.UploadResult{}, exception.NewCustomInternalServerError("Gagal membaca file")
	}
	data, err := io.ReadAll(f)
	_ = f.Close()
	if err != nil {
		return storage.UploadResult{}, exception.NewCustomInternalServerError("Gagal memproses isi file")
	}
	contentType := fh.Header.Get("Content-Type")
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	objectPath := fmt.Sprintf("silink/%s/%d_%s", folder, time.Now().Unix(), sanitizeFileName(fh.Filename))
	upRes, err := s.Uploader.Upload(ctx, objectPath, data, contentType)
	if err != nil {
		return storage.UploadResult{}, exception.NewCustomInternalServerError("Gagal menyimpan file ke database SILINK: " + err.Error())
	}
	return upRes, nil
}

func (s *SilinkService) UploadReport(
	ctx context.Context,
	currentUser *helper.JWTClaims,
	category, unitID string,
	year int,
	periodKey, notes string,
	fh *multipart.FileHeader,
) (domain.ComplianceReport, error) {
	if category == "" || unitID == "" || year <= 0 || periodKey == "" {
		return domain.ComplianceReport{}, exception.NewBadRequestError("Kategori, unit, tahun, dan periode wajib diisi")
	}

	if err := ensureFillUnit(ctx, s.DB, s.UnitRepo, currentUser, unitID); err != nil {
		return domain.ComplianceReport{}, err
	}
	periodLabel := "periode " + periodKey
	if customDocumentCategories[category] {
		saved, err := s.Repo.FindUnitDocuments(ctx, s.DB, category)
		if err != nil {
			return domain.ComplianceReport{}, err
		}
		doc, ok := findDocument(unitDocuments(saved, unitID), periodKey)
		if !ok {
			return domain.ComplianceReport{}, exception.NewBadRequestError("Laporan ini tidak ditugaskan kepada unit tersebut")
		}
		periodLabel = doc.Name
	} else if keys, ok := documentKeys[category]; ok && !durationCategories[category] && !slices.Contains(keys, periodKey) {
		return domain.ComplianceReport{}, exception.NewBadRequestError("Jenis dokumen tidak dikenal")
	}
	if err := s.ensureAssigned(ctx, category, unitID); err != nil {
		return domain.ComplianceReport{}, err
	}

	// Cek tenggat kalender unit: jika sudah lewat dan bukan revisi, tolak unggahan baru
	schedules, _ := s.Repo.FindSchedules(ctx, s.DB, category, year)
	var deadlineDate string
	var schedule domain.ComplianceSchedule
	for _, sc := range schedules {
		if sc.UnitID == unitID {
			schedule = sc
			deadlineDate = sc.Deadlines[periodKey]
			break
		}
	}
	if durationCategories[category] {
		freq, deadlines := durationSchedule(category, year, schedule)
		date, ok := deadlines[periodKey]
		if !ok {
			return domain.ComplianceReport{}, exception.NewBadRequestError(
				fmt.Sprintf("Periode ini tidak sesuai dengan durasi laporan unit (%s). Muat ulang halaman lalu coba lagi.", freq),
			)
		}
		deadlineDate = date
		periodLabel = "periode " + strings.ReplaceAll(periodKey, "|", " ")
	}
	if deadlineDate == "" {
		deadlineDate = defaultDeadlines(category, year)[periodKey]
	}
	if deadlineDate == "" && customDocumentCategories[category] {
		deadlineDate = fmt.Sprintf("%d-12-31", year)
	}
	if deadlineDate != "" && time.Now().Format("2006-01-02") > deadlineDate {
		existingReports, _ := s.Repo.FindReports(ctx, s.DB, category, year)
		isRevision := false
		candidates := normalizeReports(category, existingReports)
		if durationCategories[category] {
			own := make([]domain.ComplianceReport, 0)
			for _, er := range candidates {
				if er.UnitID == unitID {
					own = append(own, er)
				}
			}
			freq, deadlines := durationSchedule(category, year, schedule)
			candidates = durationReports(category, freq, deadlines, own)
		}
		for _, er := range candidates {
			if er.UnitID == unitID && er.PeriodKey == periodKey && er.Status == "REVISI" {
				isRevision = true
				break
			}
		}
		if !isRevision {
			return domain.ComplianceReport{}, exception.NewBadRequestError(
				fmt.Sprintf("Tenggat waktu %s sudah lewat (%s). Laporan tidak dapat diunggah lagi.", periodLabel, deadlineDate),
			)
		}
	}
	upRes, err := s.uploadFile(ctx, fmt.Sprintf("%s/%s/%d", category, unitID, year), fh)
	if err != nil {
		return domain.ComplianceReport{}, err
	}
	cr := domain.ComplianceReport{
		ID:           helper.GenerateID("CR"),
		Category:     category,
		UnitID:       unitID,
		Year:         year,
		PeriodKey:    periodKey,
		Status:       "MENUNGGU",
		FileName:     fh.Filename,
		FileSize:     upRes.Size,
		SupabasePath: upRes.Path,
		FileURL:      upRes.PublicURL,
		Notes:        strings.TrimSpace(notes),
		SubmittedBy:  currentUser.Name,
		SubmittedAt:  time.Now(),
	}
	if err := s.Repo.UpsertReport(ctx, s.DB, cr); err != nil {
		return domain.ComplianceReport{}, err
	}
	return cr, nil
}

func (s *SilinkService) VerifyReport(ctx context.Context, currentUser *helper.JWTClaims, id string, req request.VerifyDecisionRequest) error {
	if err := s.ensureUnitVerifier(ctx, currentUser, "compliance_reports", id); err != nil {
		return err
	}
	decision := strings.ToUpper(strings.TrimSpace(req.Decision))
	if decision != "DISETUJUI" && decision != "REVISI" {
		return exception.NewBadRequestError("Keputusan harus DISETUJUI atau REVISI")
	}
	note := strings.TrimSpace(req.Note)
	if decision == "REVISI" && note == "" {
		return exception.NewBadRequestError("Catatan revisi wajib diisi")
	}
	if note == "" {
		note = "Laporan telah diperiksa dan disetujui."
	}
	if err := s.Repo.VerifyReport(ctx, s.DB, id, decision, note, currentUser.Name); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return exception.NewNotFoundError("Laporan tidak ditemukan")
		}
		return err
	}
	return nil
}

func (s *SilinkService) GetNeraca(ctx context.Context, unitID string, year, month int) (domain.NeracaLimbah, error) {
	if unitID == "" || year <= 0 || month < 1 || month > 12 {
		return domain.NeracaLimbah{}, exception.NewBadRequestError("Unit, tahun, dan bulan (1..12) wajib valid")
	}
	n, err := s.Repo.FindNeraca(ctx, s.DB, unitID, year, month)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.NeracaLimbah{
				UnitID: unitID,
				Year:   year,
				Month:  month,
				Status: "BELUM_DIISI",
				Items:  []domain.NeracaItem{},
			}, nil
		}
		return domain.NeracaLimbah{}, err
	}
	return n, nil
}

func (s *SilinkService) SaveNeraca(
	ctx context.Context,
	currentUser *helper.JWTClaims,
	unitID string,
	year, month int,
	status string,
	items []domain.NeracaItem,
	fh *multipart.FileHeader,
) (domain.NeracaLimbah, error) {
	if unitID == "" || year <= 0 || month < 1 || month > 12 {
		return domain.NeracaLimbah{}, exception.NewBadRequestError("Unit, tahun, dan bulan wajib valid")
	}
	if err := ensureFillUnit(ctx, s.DB, s.UnitRepo, currentUser, unitID); err != nil {
		return domain.NeracaLimbah{}, err
	}
	if err := s.ensureAssigned(ctx, "neraca_limbah", unitID); err != nil {
		return domain.NeracaLimbah{}, err
	}
	st := strings.ToUpper(strings.TrimSpace(status))
	if st != "DRAFT" && st != "MENUNGGU" {
		st = "DRAFT"
	}
	var attName, attURL, supaPath string
	if fh != nil {
		upRes, err := s.uploadFile(ctx, fmt.Sprintf("neraca/%s/%d-%02d", unitID, year, month), fh)
		if err != nil {
			return domain.NeracaLimbah{}, err
		}
		attName = fh.Filename
		attURL = upRes.PublicURL
		supaPath = upRes.Path
	}
	now := time.Now()
	n := domain.NeracaLimbah{
		ID:             fmt.Sprintf("NRC-%s-%d-%02d", unitID, year, month),
		UnitID:         unitID,
		Year:           year,
		Month:          month,
		Status:         st,
		Items:          items,
		AttachmentName: attName,
		AttachmentURL:  attURL,
		SupabasePath:   supaPath,
		SubmittedBy:    currentUser.Name,
		SubmittedAt:    &now,
	}
	if err := s.Repo.UpsertNeraca(ctx, s.DB, n); err != nil {
		return domain.NeracaLimbah{}, err
	}
	return s.Repo.FindNeraca(ctx, s.DB, unitID, year, month)
}

func (s *SilinkService) VerifyNeraca(ctx context.Context, currentUser *helper.JWTClaims, id string, req request.VerifyDecisionRequest) error {
	if err := s.ensureUnitVerifier(ctx, currentUser, "neraca_limbah", id); err != nil {
		return err
	}
	decision := strings.ToUpper(strings.TrimSpace(req.Decision))
	if decision != "DISETUJUI" && decision != "REVISI" {
		return exception.NewBadRequestError("Keputusan harus DISETUJUI atau REVISI")
	}
	note := strings.TrimSpace(req.Note)
	if decision == "REVISI" && note == "" {
		return exception.NewBadRequestError("Catatan revisi wajib diisi")
	}
	if note == "" {
		note = "Neraca limbah B3 telah diperiksa dan disetujui."
	}
	return s.Repo.VerifyNeraca(ctx, s.DB, id, decision, note, currentUser.Name)
}

var defaultTPSChecklistQuestions = []struct {
	No         int
	Ketentuan  string
	NoteEviden string
}{
	{1, "Apakah memiliki papan nama dan titik koordinat?", "Foto papan nama dan titik koordinat TPS"},
	{2, "Apakah memiliki simbol limbah B3 sesuai dengan karakteristik limbah B3 yang disimpan?", "Foto simbol dan kriteria limbah B3"},
	{3, "Apakah memiliki rancangan bangun (design) dan luas sesuai dengan kategori, karakteristik dan jumlah limbah B3 yang disimpan?", "Rancang bangun dan desain gudang TPS"},
	{4, "Apakah limbah B3 terlindung dari hujan dan sinar matahari?", "Foto bangunan TPS"},
	{5, "Apakah bangunan memiliki sistem ventilasi udara?", "Foto ventilasi TPS"},
	{6, "Apakah bangunan memiliki sistem penerangan?", "Foto lampu TPS"},
	{7, "Apakah dinding dan atap terbuat dari bahan yang tidak mudah terbakar?", "Foto dinding dan atap TPS"},
	{8, "Apakah bangunan memiliki saluran dan bak penampung tumpahan (jika menyimpan limbah B3 cair)?", "Foto saluran dan bak penampung tumpahan"},
	{9, "Apakah bak penampung mempunyai kapasitas yang memadai untuk menampung tumpahan/ceceran?", "Foto IPAL dan bak penampung tumpahan"},
	{10, "Apakah lantai kedap air, tidak bergelombang, kuat tidak retak dan dibuat melandai turun ke arah bak penampung dengan kemiringan 1%?", "Foto lantai yang kedap air dan tidak bergelombang"},
	{11, "Apakah penyimpanan menggunakan sistem blok/sel dimana masing-masing blok dipisahkan gang/tanggul?", "Foto penataan trafo/limbah menggunakan sistem blok"},
	{12, "Apakah memiliki saluran dan bak penampung tumpahan pada area penyimpanan limbah cair?", "Foto bak penampung tumpahan oli"},
	{13, "Apakah tumpukan limbah B3 maksimal 3 lapis?", "Foto drum limbah yang sudah diberikan palet dan pembatas"},
	{14, "Apakah lokasi penyimpanan limbah B3 bebas banjir dan tidak rawan bencana?", "Peta bebas banjir / tanda lokasi gudang sebagai eviden"},
	{15, "Memiliki lokasi Penyimpanan Limbah B3 yang berada di dalam penguasaan Setiap Orang yang menghasilkan limbah B3 tersebut", "Upload HGB / dokumen penguasaan gudang"},
	{16, "Melakukan pengemasan limbah B3 sesuai dengan bentuk dan karakteristik limbah B3", "Foto tangki atau drum penampung oli bekas"},
	{17, "Memiliki kemasan berisi limbah B3 yang saling cocok (disimpan terpisah jika tidak cocok)", "Foto pemisahan kemasan sesuai karakteristik"},
	{18, "Melakukan pengemasan yang mampu mengungkung limbah B3 untuk tetap berada dalam kemasan", "Foto kondisi kemasan tertutup rapat"},
	{19, "Memiliki penutup yang kuat untuk mencegah terjadinya tumpahan saat penyimpanan, pemindahan, atau pengangkutan", "Foto penutup drum/tangki oli bekas"},
	{20, "Melakukan pengemasan limbah B3 yang dilengkapi simbol & label limbah B3 (nama, identitas penghasil, tanggal dihasilkan & pengemasan)", "Foto simbol dan label limbah pada tangki/drum"},
	{21, "Melakukan penempatan limbah B3 disesuaikan dengan jenis dan karakteristik limbah B3", "Foto penempatan limbah sesuai kategori"},
	{22, "Memastikan kondisi kemasan limbah B3 dalam kondisi baik", "Foto kemasan dalam kondisi baik dan tidak bocor"},
	{23, "Memiliki logbook/catatan untuk mendata/mencatat keluar masuk limbah B3", "Foto logbook dan papan informasi limbah"},
	{24, "Memastikan masa penyimpanan limbah B3 sesuai dengan sumber, jumlah dan kategori limbah B3", "Foto logbook dan papan informasi masa simpan"},
	{25, "Melakukan pengelolaan lanjutan terhadap limbah B3 yang disimpan di TPS (diserahkan ke pihak ketiga/dimanfaatkan internal)", "Foto eviden pengangkutan limbah dan BA serah terima"},
	{26, "Memiliki SOP penyimpanan dan/atau pengumpulan limbah B3", "Foto SOP di gudang atau ruangan TL Logistik"},
}

func DefaultTPSChecklistItems() []domain.TPSChecklistItem {
	items := make([]domain.TPSChecklistItem, 0, len(defaultTPSChecklistQuestions))
	for _, q := range defaultTPSChecklistQuestions {
		items = append(items, domain.TPSChecklistItem{
			No:         q.No,
			Ketentuan:  q.Ketentuan,
			Answer:     "", // dinilai oleh Master/Verifikator
			Keterangan: "",
			NoteEviden: q.NoteEviden,
		})
	}
	return items
}

// hideFindingNotes menyembunyikan catatan temuan verifikator dari Admin, kecuali saat checklist perlu direvisi.
// DRAFT ikut ditampilkan supaya catatan tidak hilang ketika Admin menyimpan perbaikan sementara.
func hideFindingNotes(currentUser *helper.JWTClaims, c *domain.TPSChecklist) {
	if currentUser.Role != "staf" || c.Status == "REVISI" || c.Status == "DRAFT" {
		return
	}
	for i := range c.Items {
		c.Items[i].Keterangan = ""
	}
}

func (s *SilinkService) GetTPSChecklist(ctx context.Context, currentUser *helper.JWTClaims, unitID string, year, semester int) (domain.TPSChecklist, error) {
	if unitID == "" || year <= 0 || semester < 1 || semester > 2 {
		return domain.TPSChecklist{}, exception.NewBadRequestError("Unit, tahun, dan semester wajib valid")
	}
	c, err := s.Repo.FindTPSChecklist(ctx, s.DB, unitID, year, semester)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			unit, _ := s.UnitRepo.FindByID(ctx, s.DB, unitID)
			return domain.TPSChecklist{
				UnitID:         unitID,
				Year:           year,
				Month:          semester * 6,
				Sector:         "Ketenagalistrikan (PT PLN)",
				Location:       unit.Location,
				AssessorTeam:   "",
				AssessmentDate: time.Now().Format("2006-01-02"),
				Status:         "BELUM_DIISI",
				Items:          DefaultTPSChecklistItems(),
			}, nil
		}
		return domain.TPSChecklist{}, err
	}
	hideFindingNotes(currentUser, &c)
	return c, nil
}

func (s *SilinkService) SaveTPSChecklist(
	ctx context.Context,
	currentUser *helper.JWTClaims,
	c domain.TPSChecklist,
	semester int,
	photos map[int]*multipart.FileHeader,
) (domain.TPSChecklist, error) {
	if c.UnitID == "" || c.Year <= 0 || semester < 1 || semester > 2 {
		return domain.TPSChecklist{}, exception.NewBadRequestError("Unit, tahun, dan semester wajib valid")
	}
	if err := ensureFillUnit(ctx, s.DB, s.UnitRepo, currentUser, c.UnitID); err != nil {
		return domain.TPSChecklist{}, err
	}
	if err := s.ensureAssigned(ctx, "checklist_tps", c.UnitID); err != nil {
		return domain.TPSChecklist{}, err
	}

	// Satu checklist per semester: lanjutkan data semester ini bila sudah ada
	c.Month = semester * 6
	existing, err := s.Repo.FindTPSChecklist(ctx, s.DB, c.UnitID, c.Year, semester)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return domain.TPSChecklist{}, err
	}
	found := err == nil
	if found {
		c.Month = existing.Month
	}

	// Admin hanya mengunggah foto: penilaian, catatan temuan, dan data checklist diambil dari data tersimpan
	if currentUser.Role == "staf" {
		if found {
			c.Sector = existing.Sector
			c.Location = existing.Location
			c.AssessorTeam = existing.AssessorTeam
			c.AssessmentDate = existing.AssessmentDate
			c.Items = existing.Items
		} else {
			unit, err := s.UnitRepo.FindByID(ctx, s.DB, c.UnitID)
			if err != nil {
				return domain.TPSChecklist{}, err
			}
			c.Sector = "Ketenagalistrikan (PT PLN)"
			c.Location = unit.Location
			c.AssessorTeam = ""
			c.AssessmentDate = ""
			c.Items = nil
		}
		if len(c.Items) == 0 {
			c.Items = DefaultTPSChecklistItems()
		}
	}
	if c.AssessmentDate == "" {
		c.AssessmentDate = time.Now().Format("2006-01-02")
	}

	for idx := range c.Items {
		no := c.Items[idx].No
		if a := c.Items[idx].Answer; a != "YA" && a != "TIDAK" {
			c.Items[idx].Answer = ""
		}
		if fh, ok := photos[no]; ok && fh != nil {
			upRes, err := s.uploadFile(ctx, fmt.Sprintf("tps/%s/%d-%02d/item-%d", c.UnitID, c.Year, c.Month, no), fh)
			if err != nil {
				return domain.TPSChecklist{}, err
			}
			c.Items[idx].PhotoName = fh.Filename
			c.Items[idx].PhotoURL = upRes.PublicURL
		}
	}
	if c.Status != "DRAFT" && c.Status != "MENUNGGU" {
		c.Status = "MENUNGGU"
	}
	c.ID = fmt.Sprintf("TPS-%s-%d-%02d", c.UnitID, c.Year, c.Month)
	c.SubmittedBy = currentUser.Name
	c.SubmittedAt = time.Now()
	if err := s.Repo.UpsertTPSChecklist(ctx, s.DB, c); err != nil {
		return domain.TPSChecklist{}, err
	}
	saved, err := s.Repo.FindTPSChecklist(ctx, s.DB, c.UnitID, c.Year, semester)
	if err != nil {
		return domain.TPSChecklist{}, err
	}
	hideFindingNotes(currentUser, &saved)
	return saved, nil
}

func (s *SilinkService) VerifyTPSChecklist(ctx context.Context, currentUser *helper.JWTClaims, id string, req request.VerifyDecisionRequest) error {
	if err := s.ensureUnitVerifier(ctx, currentUser, "tps_checklists", id); err != nil {
		return err
	}
	decision := strings.ToUpper(strings.TrimSpace(req.Decision))
	if decision != "DISETUJUI" && decision != "REVISI" {
		return exception.NewBadRequestError("Keputusan harus DISETUJUI atau REVISI")
	}
	note := strings.TrimSpace(req.Note)
	if decision == "REVISI" && note == "" {
		return exception.NewBadRequestError("Catatan revisi wajib diisi")
	}
	if note == "" {
		note = "Checklist Gudang TPS LB3 telah diperiksa dan disetujui."
	}

	items, status, err := s.Repo.FindTPSChecklistItems(ctx, s.DB, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return exception.NewNotFoundError("Checklist tidak ditemukan")
		}
		return err
	}
	if status != "MENUNGGU" {
		return exception.NewBadRequestError("Checklist ini tidak sedang menunggu verifikasi")
	}
	assessments := make(map[int]request.ChecklistAssessment, len(req.Items))
	for _, a := range req.Items {
		assessments[a.No] = a
	}
	for i := range items {
		if a, ok := assessments[items[i].No]; ok {
			if a.Answer != "YA" && a.Answer != "TIDAK" {
				a.Answer = ""
			}
			items[i].Answer = a.Answer
			items[i].Keterangan = strings.TrimSpace(a.Keterangan)
		}
		if decision == "DISETUJUI" && items[i].Answer == "" {
			return exception.NewBadRequestError(fmt.Sprintf("Ketentuan nomor %d belum dinilai (YA/TIDAK)", items[i].No))
		}
	}
	return s.Repo.VerifyTPSChecklist(ctx, s.DB, id, decision, note, currentUser.Name, items)
}
