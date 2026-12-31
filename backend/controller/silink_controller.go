package controller

import (
	"arsip-kontrol-backend/exception"
	"arsip-kontrol-backend/middleware"
	"arsip-kontrol-backend/models/domain"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"arsip-kontrol-backend/services"
	"encoding/json"
	"mime/multipart"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v2"
)

type SilinkController struct {
	Service *services.SilinkService
}

func NewSilinkController(service *services.SilinkService) *SilinkController {
	return &SilinkController{Service: service}
}

func (c *SilinkController) GetMatrix(ctx *fiber.Ctx) error {
	category := ctx.Query("category", "rkl_rpl")
	year, _ := strconv.Atoi(ctx.Query("year", "2026"))
	res, err := c.Service.GetMatrix(ctx.Context(), category, year)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *SilinkController) UpsertSchedule(ctx *fiber.Ctx) error {
	var req request.ComplianceScheduleUpsertRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format jadwal tidak valid")
	}
	res, err := c.Service.UpsertSchedule(ctx.Context(), req)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *SilinkController) UploadReport(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	category := strings.TrimSpace(ctx.FormValue("category"))
	unitID := strings.TrimSpace(ctx.FormValue("unitId"))
	year, _ := strconv.Atoi(ctx.FormValue("year"))
	periodKey := strings.TrimSpace(ctx.FormValue("periodKey"))
	notes := ctx.FormValue("notes")

	fh, err := ctx.FormFile("file")
	if err != nil {
		return exception.NewBadRequestError("File laporan wajib dilampirkan")
	}

	res, err := c.Service.UploadReport(ctx.Context(), currentUser, category, unitID, year, periodKey, notes, fh)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusCreated).JSON(response.WebResponse{
		Code:   fiber.StatusCreated,
		Status: "CREATED",
		Data:   res,
	})
}

func (c *SilinkController) VerifyReport(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	var req request.VerifyDecisionRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format verifikasi tidak valid")
	}
	if err := c.Service.VerifyReport(ctx.Context(), currentUser, ctx.Params("id"), req); err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   fiber.Map{"verified": true},
	})
}

func (c *SilinkController) GetNeraca(ctx *fiber.Ctx) error {
	unitID := ctx.Query("unitId")
	year, _ := strconv.Atoi(ctx.Query("year", "2026"))
	month, _ := strconv.Atoi(ctx.Query("month", "1"))
	res, err := c.Service.GetNeraca(ctx.Context(), unitID, year, month)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *SilinkController) SaveNeraca(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	unitID := strings.TrimSpace(ctx.FormValue("unitId"))
	year, _ := strconv.Atoi(ctx.FormValue("year"))
	month, _ := strconv.Atoi(ctx.FormValue("month"))
	status := ctx.FormValue("status", "DRAFT")
	itemsJSON := ctx.FormValue("items", "[]")

	var items []domain.NeracaItem
	if err := json.Unmarshal([]byte(itemsJSON), &items); err != nil {
		return exception.NewBadRequestError("Format JSON items neraca tidak valid")
	}

	fh, _ := ctx.FormFile("attachment")
	res, err := c.Service.SaveNeraca(ctx.Context(), currentUser, unitID, year, month, status, items, fh)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *SilinkController) VerifyNeraca(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	var req request.VerifyDecisionRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format verifikasi tidak valid")
	}
	if err := c.Service.VerifyNeraca(ctx.Context(), currentUser, ctx.Params("id"), req); err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   fiber.Map{"verified": true},
	})
}

func (c *SilinkController) GetTPSChecklist(ctx *fiber.Ctx) error {
	unitID := ctx.Query("unitId")
	year, _ := strconv.Atoi(ctx.Query("year", "2026"))
	semester, _ := strconv.Atoi(ctx.Query("semester", "1"))
	res, err := c.Service.GetTPSChecklist(ctx.Context(), middleware.GetCurrentUser(ctx), unitID, year, semester)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *SilinkController) SaveTPSChecklist(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	form, err := ctx.MultipartForm()
	if err != nil {
		return exception.NewBadRequestError("Gagal membaca form checklist TPS")
	}

	getVal := func(k string) string {
		if arr, ok := form.Value[k]; ok && len(arr) > 0 {
			return arr[0]
		}
		return ""
	}

	year, _ := strconv.Atoi(getVal("year"))
	semester, _ := strconv.Atoi(getVal("semester"))

	var items []domain.TPSChecklistItem
	if err := json.Unmarshal([]byte(getVal("items")), &items); err != nil {
		return exception.NewBadRequestError("Format items checklist tidak valid")
	}

	photos := make(map[int]*multipart.FileHeader)
	for key, fhs := range form.File {
		if strings.HasPrefix(key, "photo_") && len(fhs) > 0 {
			noStr := strings.TrimPrefix(key, "photo_")
			if no, err := strconv.Atoi(noStr); err == nil {
				photos[no] = fhs[0]
			}
		}
	}

	payload := domain.TPSChecklist{
		UnitID:         strings.TrimSpace(getVal("unitId")),
		Year:           year,
		Sector:         strings.TrimSpace(getVal("sector")),
		Location:       strings.TrimSpace(getVal("location")),
		AssessorTeam:   strings.TrimSpace(getVal("assessorTeam")),
		AssessmentDate: strings.TrimSpace(getVal("assessmentDate")),
		Status:         strings.ToUpper(strings.TrimSpace(getVal("status"))),
		Items:          items,
	}

	res, err := c.Service.SaveTPSChecklist(ctx.Context(), currentUser, payload, semester, photos)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *SilinkController) VerifyTPSChecklist(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	var req request.VerifyDecisionRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format verifikasi tidak valid")
	}
	if err := c.Service.VerifyTPSChecklist(ctx.Context(), currentUser, ctx.Params("id"), req); err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   fiber.Map{"verified": true},
	})
}

func (c *SilinkController) GetAssignment(ctx *fiber.Ctx) error {
	targets, err := c.Service.GetAssignment(ctx.Context(), ctx.Params("category"))
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   fiber.Map{"targetUnits": targets},
	})
}

func (c *SilinkController) UpdateUnitDocuments(ctx *fiber.Ctx) error {
	var req request.UnitDocumentsRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format daftar laporan tidak valid")
	}
	docs, err := c.Service.UpdateUnitDocuments(ctx.Context(), ctx.Params("category"), ctx.Params("unitId"), req.Documents)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   fiber.Map{"documents": docs},
	})
}

func (c *SilinkController) UpdateAssignment(ctx *fiber.Ctx) error {
	var req request.TargetUnitsRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format unit wajib lapor tidak valid")
	}
	if err := c.Service.UpdateAssignment(ctx.Context(), ctx.Params("category"), req.TargetUnits); err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   fiber.Map{"targetUnits": req.TargetUnits},
	})
}
