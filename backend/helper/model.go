package helper

import (
	"arsip-kontrol-backend/models/domain"
	"arsip-kontrol-backend/models/dto/response"
	"fmt"
	"time"
)

var dayNamesID = map[int]string{
	1: "Senin",
	2: "Selasa",
	3: "Rabu",
	4: "Kamis",
	5: "Jumat",
	6: "Sabtu",
	7: "Minggu",
}

func FormatTaskDeadline(period, deadline string, deadlineDay *int, deadlineTime string) string {
	tStr := deadlineTime
	if tStr == "" {
		tStr = "23:59"
	}
	switch period {
	case "Harian":
		return fmt.Sprintf("Setiap hari pukul %s", tStr)
	case "Mingguan":
		dayName := "Senin"
		if deadlineDay != nil {
			if name, ok := dayNamesID[*deadlineDay]; ok {
				dayName = name
			}
		}
		return fmt.Sprintf("Setiap %s pukul %s", dayName, tStr)
	case "Bulanan":
		dayNum := 1
		if deadlineDay != nil && *deadlineDay >= 1 && *deadlineDay <= 31 {
			dayNum = *deadlineDay
		}
		return fmt.Sprintf("Setiap tanggal %d pukul %s", dayNum, tStr)
	case "Tahunan":
		if parsed, err := time.Parse("2006-01-02", deadline); err == nil {
			return fmt.Sprintf("Tahunan (%s pukul %s)", parsed.Format("02 Jan 2006"), tStr)
		}
		return fmt.Sprintf("Tahunan (%s pukul %s)", deadline, tStr)
	case "Insidental":
		if parsed, err := time.Parse("2006-01-02", deadline); err == nil {
			return fmt.Sprintf("%s pukul %s", parsed.Format("02 Jan 2006"), tStr)
		}
		return fmt.Sprintf("%s pukul %s", deadline, tStr)
	default:
		return fmt.Sprintf("%s pukul %s", deadline, tStr)
	}
}

func ToUserResponse(u domain.User, unitCode, unitName string) response.UserResponse {
	return response.UserResponse{
		ID:       u.ID,
		Name:     u.Name,
		Username: u.Username,
		Role:     u.Role,
		UnitID:   u.UnitID,
		UnitCode: unitCode,
		UnitName: unitName,
		Active:   u.Active,
	}
}

func ToUnitResponse(u domain.Unit, memberCount int) response.UnitResponse {
	return response.UnitResponse{
		ID:          u.ID,
		Code:        u.Code,
		Name:        u.Name,
		Level:       u.Level,
		ParentID:    u.ParentID,
		Location:    u.Location,
		MemberCount: memberCount,
	}
}

func ToTaskResponse(t domain.Task, submissionCount int) response.TaskResponse {
	dTime := t.DeadlineTime
	if dTime == "" {
		dTime = "23:59"
	}
	label := FormatTaskDeadline(t.Period, t.Deadline, t.DeadlineDay, dTime)
	if len(t.DeadlineDates) > 0 {
		if t.Period == "Mingguan" {
			label = fmt.Sprintf("Jadwal kalender (%d minggu) • pukul %s", len(t.DeadlineDates), dTime)
		} else if t.Period == "Bulanan" {
			label = fmt.Sprintf("Jadwal kalender (%d bulan) • pukul %s", len(t.DeadlineDates), dTime)
		}
	}
	return response.TaskResponse{
		ID:              t.ID,
		Title:           t.Title,
		Description:     t.Description,
		Period:          t.Period,
		Deadline:        t.Deadline,
		DeadlineDay:     t.DeadlineDay,
		DeadlineTime:    dTime,
		DeadlineDates:   t.DeadlineDates,
		DeadlineLabel:   label,
		TargetUnits:     t.TargetUnits,
		Fields:          t.Fields,
		SubmissionCount: submissionCount,
	}
}

func ToSubmissionResponse(s domain.Submission, taskTitle, taskPeriod, taskDeadline, unitCode, unitName string) response.SubmissionResponse {
	verifiedAt := ""
	if s.VerifiedAt != nil {
		verifiedAt = s.VerifiedAt.Format("2006-01-02 15:04")
	}
	return response.SubmissionResponse{
		ID:            s.ID,
		TaskID:        s.TaskID,
		TaskTitle:     taskTitle,
		TaskPeriod:    taskPeriod,
		TaskDeadline:  taskDeadline,
		UnitID:        s.UnitID,
		UnitCode:      unitCode,
		UnitName:      unitName,
		SubmitterID:   s.SubmitterID,
		SubmitterName: s.SubmitterName,
		SubmitterRole: s.SubmitterRole,
		Version:       fmt.Sprintf("v%d", s.Version),
		SubmittedAt:   s.SubmittedAt.Format("2006-01-02 15:04"),
		Status:        s.Status,
		Values:        s.Values,
		VerifierNote:  s.VerifierNote,
		VerifiedBy:    s.VerifiedBy,
		VerifiedAt:    verifiedAt,
	}
}
