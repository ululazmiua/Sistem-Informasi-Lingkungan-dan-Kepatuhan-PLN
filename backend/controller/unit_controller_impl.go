package controller

import (
	"arsip-kontrol-backend/exception"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"arsip-kontrol-backend/services"

	"github.com/gofiber/fiber/v2"
)

type UnitControllerImpl struct {
	UnitService services.UnitService
}

func NewUnitController(unitService services.UnitService) UnitController {
	return &UnitControllerImpl{UnitService: unitService}
}

func (c *UnitControllerImpl) FindAll(ctx *fiber.Ctx) error {
	res, err := c.UnitService.FindAll(ctx.Context())
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *UnitControllerImpl) Create(ctx *fiber.Ctx) error {
	var req request.UnitCreateRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format data unit tidak valid")
	}
	res, err := c.UnitService.Create(ctx.Context(), req)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusCreated).JSON(response.WebResponse{
		Code:   fiber.StatusCreated,
		Status: "CREATED",
		Data:   res,
	})
}

func (c *UnitControllerImpl) Update(ctx *fiber.Ctx) error {
	var req request.UnitCreateRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format data unit tidak valid")
	}
	res, err := c.UnitService.Update(ctx.Context(), ctx.Params("id"), req)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *UnitControllerImpl) Delete(ctx *fiber.Ctx) error {
	id := ctx.Params("id")
	if err := c.UnitService.Delete(ctx.Context(), id); err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   fiber.Map{"deleted": true},
	})
}
