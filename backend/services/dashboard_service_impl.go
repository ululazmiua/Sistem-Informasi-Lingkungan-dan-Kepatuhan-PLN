package services

import (
	"arsip-kontrol-backend/helper"
	"arsip-kontrol-backend/models/dto/response"
	"arsip-kontrol-backend/repository"
	"context"
	"database/sql"
	"fmt"
	"math"
	"time"
)

type DashboardServiceImpl struct {
	DB             *sql.DB
	UnitRepo       repository.UnitRepository
	TaskRepo       repository.TaskRepository
	SubmissionRepo repository.SubmissionRepository
	SilinkRepo     *repository.SilinkRepository
}

func NewDashboardService(
	db *sql.DB,
	unitRepo repository.UnitRepository,
	taskRepo repository.TaskRepository,
	subRepo repository.SubmissionRepository,
	silinkRepo *repository.SilinkRepository,
) DashboardService {
	return &DashboardServiceImpl{
		DB:             db,
		UnitRepo:       unitRepo,
		TaskRepo:       taskRepo,
		SubmissionRepo: subRepo,
		SilinkRepo:     silinkRepo,
	}
}

func (s *DashboardServiceImpl) GetSummary(ctx context.Context, currentUser *helper.JWTClaims) (response.DashboardSummaryResponse, error) {
	units, memberCounts, err := s.UnitRepo.FindAll(ctx, s.DB)
	if err != nil {
		return response.DashboardSummaryResponse{}, err
	}
	tasks, _, err := s.TaskRepo.FindAll(ctx, s.DB)
	if err != nil {
		return response.DashboardSummaryResponse{}, err
	}

	filter := repository.SubmissionFilter{}
	subs, err := s.SubmissionRepo.FindAll(ctx, s.DB, filter)
	if err != nil {
		return response.DashboardSummaryResponse{}, err
	}

	approvedCount, pendingCount, revisionCount := 0, 0, 0
	for _, d := range subs {
		switch d.Submission.Status {
		case "DISETUJUI":
			approvedCount++
		case "MENUNGGU":
			pendingCount++
		case "REVISI":
			revisionCount++
		}
	}

	progressList := make([]response.UnitProgressResponse, 0)
	for _, u := range units {
		assignedCount := 0
		for _, t := range tasks {
			if isTaskTargetedToUnit(t, u.ID) {
				assignedCount++
			}
		}

		uApproved, uPending, uRevision, uTotal := 0, 0, 0, 0
		completedTasks := make(map[string]bool)
		for _, d := range subs {
			if d.Submission.UnitID != u.ID {
				continue
			}
			uTotal++
			switch d.Submission.Status {
			case "DISETUJUI":
				uApproved++
				completedTasks[d.Submission.TaskID] = true
			case "MENUNGGU":
				uPending++
			case "REVISI":
				uRevision++
			}
		}

		pct := 0
		if assignedCount > 0 {
			pct = int(math.Round(float64(len(completedTasks)) / float64(assignedCount) * 100))
		}

		progressList = append(progressList, response.UnitProgressResponse{
			UnitID:        u.ID,
			UnitCode:      u.Code,
			UnitName:      u.Name,
			Location:      u.Location,
			MemberCount:   memberCounts[u.ID],
			AssignedCount: assignedCount,
			TotalSubs:     uTotal,
			Approved:      uApproved,
			Pending:       uPending,
			Revision:      uRevision,
			Pct:           pct,
		})
	}

	totalTasks := len(tasks)
	if currentUser.Role != "master" && currentUser.UnitID != nil {
		count := 0
		for _, t := range tasks {
			if isTaskTargetedToUnit(t, *currentUser.UnitID) {
				count++
			}
		}
		totalTasks = count
	}

	return response.DashboardSummaryResponse{
		TotalUnits:    len(units),
		TotalTasks:    totalTasks,
		ApprovedCount: approvedCount,
		PendingCount:  pendingCount,
		RevisionCount: revisionCount,
		UnitProgress:  progressList,
	}, nil
}

var indonesianMonthsShort = [...]string{"Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"}
var indonesianMonthsFull = [...]string{"Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"}

func (s *DashboardServiceImpl) GetChartSeries(ctx context.Context, currentUser *helper.JWTClaims, mode, unitFilter string) ([]response.ChartPointResponse, error) {
	subs, err := s.SubmissionRepo.FindAll(ctx, s.DB, repository.SubmissionFilter{})
	if err != nil {
		return nil, err
	}

	// Gabungkan semua jenis laporan: laporan lainnya, matriks kepatuhan, neraca, dan checklist TPS
	entries, err := s.SilinkRepo.FindReportStatuses(ctx, s.DB)
	if err != nil {
		return nil, err
	}
	for _, d := range subs {
		entries = append(entries, repository.ReportStatusEntry{
			UnitID:      d.Submission.UnitID,
			Status:      d.Submission.Status,
			SubmittedAt: d.Submission.SubmittedAt,
		})
	}

	if unitFilter != "" && unitFilter != "ALL" {
		included := map[string]bool{unitFilter: true}
		// Filter Master mencakup unit yang dipilih dan semua unit di bawahnya
		if currentUser.Role == "master" {
			units, _, err := s.UnitRepo.FindAll(ctx, s.DB)
			if err != nil {
				return nil, err
			}
			for added := true; added; {
				added = false
				for _, u := range units {
					if u.ParentID != nil && included[*u.ParentID] && !included[u.ID] {
						included[u.ID] = true
						added = true
					}
				}
			}
		}
		selected := make([]repository.ReportStatusEntry, 0, len(entries))
		for _, e := range entries {
			if included[e.UnitID] {
				selected = append(selected, e)
			}
		}
		entries = selected
	}

	now := time.Now()
	if mode == "period" {
		// 4 Triwulan tahun berjalan
		year := now.Year()
		currentQ := (int(now.Month())-1)/3 + 1
		points := make([]response.ChartPointResponse, 0, 4)
		for q := 1; q <= 4; q++ {
			approved, pending, revision := 0, 0, 0
			for _, d := range entries {
				if d.SubmittedAt.Year() != year {
					continue
				}
				subQ := (int(d.SubmittedAt.Month())-1)/3 + 1
				if subQ != q {
					continue
				}
				switch d.Status {
				case "DISETUJUI":
					approved++
				case "MENUNGGU":
					pending++
				case "REVISI":
					revision++
				}
			}
			total := approved + pending + revision
			pct := 0
			if total > 0 {
				pct = int(math.Round(float64(approved) / float64(total) * 100))
			}
			label := fmt.Sprintf("P%d", q)
			full := fmt.Sprintf("Periode %d (Triwulan %d - %d)", q, q, year)
			if q == currentQ {
				label += "*"
				full += " [Berjalan]"
			}
			points = append(points, response.ChartPointResponse{
				Label:    label,
				Full:     full,
				Approved: approved,
				Pending:  pending,
				Revision: revision,
				Total:    total,
				Pct:      pct,
			})
		}
		return points, nil
	}

	// Default: 6 bulan terakhir (real-time dari MySQL)
	points := make([]response.ChartPointResponse, 0, 6)
	for i := 5; i >= 0; i-- {
		target := time.Date(now.Year(), now.Month()-time.Month(i), 1, 0, 0, 0, 0, now.Location())
		approved, pending, revision := 0, 0, 0
		for _, d := range entries {
			if d.SubmittedAt.Year() == target.Year() && d.SubmittedAt.Month() == target.Month() {
				switch d.Status {
				case "DISETUJUI":
					approved++
				case "MENUNGGU":
					pending++
				case "REVISI":
					revision++
				}
			}
		}
		total := approved + pending + revision
		pct := 0
		if total > 0 {
			pct = int(math.Round(float64(approved) / float64(total) * 100))
		}
		mIdx := int(target.Month()) - 1
		label := indonesianMonthsShort[mIdx]
		full := fmt.Sprintf("%s %d", indonesianMonthsFull[mIdx], target.Year())
		if i == 0 {
			label += "*"
			full += " [Berjalan]"
		}
		points = append(points, response.ChartPointResponse{
			Label:    label,
			Full:     full,
			Approved: approved,
			Pending:  pending,
			Revision: revision,
			Total:    total,
			Pct:      pct,
		})
	}
	return points, nil
}
