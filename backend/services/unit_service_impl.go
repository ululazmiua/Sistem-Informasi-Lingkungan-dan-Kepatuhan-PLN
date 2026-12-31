package services

import (
	"arsip-kontrol-backend/exception"
	"arsip-kontrol-backend/helper"
	"arsip-kontrol-backend/models/domain"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"arsip-kontrol-backend/repository"
	"context"
	"database/sql"
	"errors"
	"strings"
)

type UnitServiceImpl struct {
	DB       *sql.DB
	UnitRepo repository.UnitRepository
}

func NewUnitService(db *sql.DB, unitRepo repository.UnitRepository) UnitService {
	return &UnitServiceImpl{DB: db, UnitRepo: unitRepo}
}

func (s *UnitServiceImpl) FindAll(ctx context.Context) ([]response.UnitResponse, error) {
	units, counts, err := s.UnitRepo.FindAll(ctx, s.DB)
	if err != nil {
		return nil, err
	}
	res := make([]response.UnitResponse, 0, len(units))
	for _, u := range units {
		res = append(res, helper.ToUnitResponse(u, counts[u.ID]))
	}
	return res, nil
}

func (s *UnitServiceImpl) Create(ctx context.Context, req request.UnitCreateRequest) (response.UnitResponse, error) {
	code := strings.ToUpper(strings.TrimSpace(req.Code))
	name := strings.TrimSpace(req.Name)
	location := strings.TrimSpace(req.Location)
	level := strings.TrimSpace(strings.ToLower(req.Level))
	if level == "" {
		level = "pelaksana"
	}
	if level != "induk" && level != "pelaksana" && level != "layanan" {
		return response.UnitResponse{}, exception.NewBadRequestError("Tingkatan unit harus 'induk', 'pelaksana', atau 'layanan'")
	}
	if code == "" || name == "" || location == "" {
		return response.UnitResponse{}, exception.NewBadRequestError("Kode, nama, dan lokasi unit wajib diisi")
	}
	if len(code) > 20 {
		return response.UnitResponse{}, exception.NewBadRequestError("Kode unit maksimal 20 karakter")
	}

	var parentID *string
	if level != "induk" && req.ParentID != nil && strings.TrimSpace(*req.ParentID) != "" {
		pid := strings.TrimSpace(*req.ParentID)
		parentID = &pid
	}

	unit := domain.Unit{
		ID:       helper.GenerateID("U-" + code),
		Code:     code,
		Name:     name,
		Level:    level,
		ParentID: parentID,
		Location: location,
	}
	created, err := s.UnitRepo.Create(ctx, s.DB, unit)
	if err != nil {
		return response.UnitResponse{}, err
	}
	return helper.ToUnitResponse(created, 0), nil
}

// Update mengubah data unit tanpa mengganti ID, sehingga akun dan laporannya tetap terhubung.
func (s *UnitServiceImpl) Update(ctx context.Context, id string, req request.UnitCreateRequest) (response.UnitResponse, error) {
	units, counts, err := s.UnitRepo.FindAll(ctx, s.DB)
	if err != nil {
		return response.UnitResponse{}, err
	}
	byID := make(map[string]domain.Unit, len(units))
	hasChildren := false
	for _, u := range units {
		byID[u.ID] = u
		if u.ParentID != nil && *u.ParentID == id {
			hasChildren = true
		}
	}
	unit, ok := byID[id]
	if !ok {
		return response.UnitResponse{}, exception.NewNotFoundError("Unit tidak ditemukan")
	}

	code := strings.ToUpper(strings.TrimSpace(req.Code))
	name := strings.TrimSpace(req.Name)
	location := strings.TrimSpace(req.Location)
	level := strings.ToLower(strings.TrimSpace(req.Level))
	if code == "" || name == "" || location == "" {
		return response.UnitResponse{}, exception.NewBadRequestError("Kode, nama, dan lokasi unit wajib diisi")
	}
	if len([]rune(code)) > 20 {
		return response.UnitResponse{}, exception.NewBadRequestError("Kode unit maksimal 20 karakter")
	}
	if len([]rune(name)) > 150 || len([]rune(location)) > 150 {
		return response.UnitResponse{}, exception.NewBadRequestError("Nama dan lokasi unit maksimal 150 karakter")
	}
	parentLevels := map[string]string{"induk": "", "pelaksana": "induk", "layanan": "pelaksana"}
	parentLevel, ok := parentLevels[level]
	if !ok {
		return response.UnitResponse{}, exception.NewBadRequestError("Tingkatan unit harus 'induk', 'pelaksana', atau 'layanan'")
	}
	if level != unit.Level && hasChildren {
		return response.UnitResponse{}, exception.NewBadRequestError("Tingkatan tidak bisa diubah karena unit ini masih memiliki unit di bawahnya")
	}

	var parentID *string
	if level != "induk" && req.ParentID != nil && strings.TrimSpace(*req.ParentID) != "" {
		pid := strings.TrimSpace(*req.ParentID)
		parent, ok := byID[pid]
		if !ok {
			return response.UnitResponse{}, exception.NewNotFoundError("Unit atasan tidak ditemukan")
		}
		// Atasan lama yang tidak diubah tetap diterima; atasan baru harus tepat satu tingkat di atas.
		unchanged := level == unit.Level && unit.ParentID != nil && *unit.ParentID == pid
		if !unchanged && (pid == id || parent.Level != parentLevel) {
			return response.UnitResponse{}, exception.NewBadRequestError("Unit atasan harus satu tingkat di atas unit ini")
		}
		parentID = &pid
	}

	unit.Code, unit.Name, unit.Level, unit.ParentID, unit.Location = code, name, level, parentID, location
	if err := s.UnitRepo.Update(ctx, s.DB, unit); err != nil {
		return response.UnitResponse{}, err
	}
	return helper.ToUnitResponse(unit, counts[id]), nil
}

func (s *UnitServiceImpl) Delete(ctx context.Context, id string) error {
	count, err := s.UnitRepo.Count(ctx, s.DB)
	if err != nil {
		return err
	}
	if count <= 1 {
		return exception.NewBadRequestError("Minimal harus ada 1 unit aktif")
	}
	if _, err := s.UnitRepo.FindByID(ctx, s.DB, id); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return exception.NewNotFoundError("Unit tidak ditemukan")
		}
		return err
	}
	return s.UnitRepo.Delete(ctx, s.DB, id)
}
