package controller

import (
	"arsip-kontrol-backend/exception"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"arsip-kontrol-backend/services"

	"github.com/gofiber/fiber/v2"
)

type UserControllerImpl struct {
	UserService services.UserService
}

func NewUserController(userService services.UserService) UserController {
	return &UserControllerImpl{UserService: userService}
}

func (c *UserControllerImpl) FindAllEmployees(ctx *fiber.Ctx) error {
	res, err := c.UserService.FindAllEmployees(ctx.Context())
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *UserControllerImpl) Create(ctx *fiber.Ctx) error {
	var req request.UserCreateRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format data akun tidak valid")
	}
	res, err := c.UserService.Create(ctx.Context(), req)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusCreated).JSON(response.WebResponse{
		Code:   fiber.StatusCreated,
		Status: "CREATED",
		Data:   res,
	})
}

func (c *UserControllerImpl) Update(ctx *fiber.Ctx) error {
	id := ctx.Params("id")
	var req request.UserUpdateRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format data pembaruan akun tidak valid")
	}
	res, err := c.UserService.Update(ctx.Context(), id, req)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *UserControllerImpl) Delete(ctx *fiber.Ctx) error {
	id := ctx.Params("id")
	if err := c.UserService.Delete(ctx.Context(), id); err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   fiber.Map{"deleted": true},
	})
}

func (c *UserControllerImpl) ResetPassword(ctx *fiber.Ctx) error {
	var req request.UserPasswordRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format kata sandi tidak valid")
	}
	if err := c.UserService.ResetPassword(ctx.Context(), ctx.Params("id"), req.Password); err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   fiber.Map{"updated": true},
	})
}
