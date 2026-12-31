package controller

import (
	"arsip-kontrol-backend/exception"
	"arsip-kontrol-backend/middleware"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"arsip-kontrol-backend/services"

	"github.com/gofiber/fiber/v2"
)

type TaskControllerImpl struct {
	TaskService services.TaskService
}

func NewTaskController(taskService services.TaskService) TaskController {
	return &TaskControllerImpl{TaskService: taskService}
}

func (c *TaskControllerImpl) FindAll(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	res, err := c.TaskService.FindAll(ctx.Context(), currentUser)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *TaskControllerImpl) FindByID(ctx *fiber.Ctx) error {
	res, err := c.TaskService.FindByID(ctx.Context(), ctx.Params("id"))
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *TaskControllerImpl) Create(ctx *fiber.Ctx) error {
	var req request.TaskCreateRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format data tugas tidak valid")
	}
	currentUser := middleware.GetCurrentUser(ctx)
	res, err := c.TaskService.Create(ctx.Context(), currentUser, req)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusCreated).JSON(response.WebResponse{
		Code:   fiber.StatusCreated,
		Status: "CREATED",
		Data:   res,
	})
}

func (c *TaskControllerImpl) Delete(ctx *fiber.Ctx) error {
	if err := c.TaskService.Delete(ctx.Context(), ctx.Params("id")); err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   fiber.Map{"deleted": true},
	})
}

func (c *TaskControllerImpl) UpdateTargetUnits(ctx *fiber.Ctx) error {
	var req request.TargetUnitsRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format target unit tidak valid")
	}
	if err := c.TaskService.UpdateTargetUnits(ctx.Context(), ctx.Params("id"), req.TargetUnits); err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   fiber.Map{"targetUnits": req.TargetUnits},
	})
}
