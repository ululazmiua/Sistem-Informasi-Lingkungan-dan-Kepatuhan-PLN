package controller

import (
	"arsip-kontrol-backend/exception"
	"arsip-kontrol-backend/middleware"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"arsip-kontrol-backend/services"
	"encoding/json"
	"mime/multipart"
	"strings"

	"github.com/gofiber/fiber/v2"
)

type SubmissionControllerImpl struct {
	SubmissionService services.SubmissionService
}

func NewSubmissionController(subService services.SubmissionService) SubmissionController {
	return &SubmissionControllerImpl{SubmissionService: subService}
}

func extractSubmissionForm(ctx *fiber.Ctx) (string, map[string]any, map[string]*multipart.FileHeader, error) {
	values := make(map[string]any)
	files := make(map[string]*multipart.FileHeader)

	ct := ctx.Get("Content-Type")
	if strings.Contains(ct, "multipart/form-data") {
		form, err := ctx.MultipartForm()
		if err != nil {
			return "", nil, nil, exception.NewBadRequestError("Gagal membaca form upload")
		}
		taskID := ""
		if tArr, ok := form.Value["taskId"]; ok && len(tArr) > 0 {
			taskID = strings.TrimSpace(tArr[0])
		}
		if vArr, ok := form.Value["values"]; ok && len(vArr) > 0 && strings.TrimSpace(vArr[0]) != "" {
			if err := json.Unmarshal([]byte(vArr[0]), &values); err != nil {
				return "", nil, nil, exception.NewBadRequestError("Format JSON kolom values tidak valid")
			}
		}
		for key, fhs := range form.File {
			if len(fhs) > 0 {
				fieldID := strings.TrimPrefix(key, "file_")
				files[fieldID] = fhs[0]
			}
		}
		return taskID, values, files, nil
	}

	var req request.SubmissionCreateRequest
	if err := ctx.BodyParser(&req); err != nil {
		return "", nil, nil, exception.NewBadRequestError("Format data laporan tidak valid")
	}
	if req.Values != nil {
		values = req.Values
	}
	return strings.TrimSpace(req.TaskID), values, files, nil
}

func (c *SubmissionControllerImpl) FindAll(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	unitFilter := ctx.Query("unitId")
	statusFilter := ctx.Query("status")
	scope := ctx.Query("scope")

	res, err := c.SubmissionService.FindAll(ctx.Context(), currentUser, unitFilter, statusFilter, scope)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *SubmissionControllerImpl) FindByID(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	res, err := c.SubmissionService.FindByID(ctx.Context(), currentUser, ctx.Params("id"))
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *SubmissionControllerImpl) Create(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	taskID, values, files, err := extractSubmissionForm(ctx)
	if err != nil {
		return err
	}
	if taskID == "" {
		return exception.NewBadRequestError("taskId wajib diisi")
	}

	res, err := c.SubmissionService.Create(ctx.Context(), currentUser, taskID, strings.TrimSpace(ctx.FormValue("unitId")), values, files)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusCreated).JSON(response.WebResponse{
		Code:   fiber.StatusCreated,
		Status: "CREATED",
		Data:   res,
	})
}

func (c *SubmissionControllerImpl) Resubmit(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	_, values, files, err := extractSubmissionForm(ctx)
	if err != nil {
		return err
	}

	res, err := c.SubmissionService.Resubmit(ctx.Context(), currentUser, ctx.Params("id"), values, files)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *SubmissionControllerImpl) Verify(ctx *fiber.Ctx) error {
	var req request.SubmissionVerifyRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format data verifikasi tidak valid")
	}
	currentUser := middleware.GetCurrentUser(ctx)
	res, err := c.SubmissionService.Verify(ctx.Context(), currentUser, ctx.Params("id"), req)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}
