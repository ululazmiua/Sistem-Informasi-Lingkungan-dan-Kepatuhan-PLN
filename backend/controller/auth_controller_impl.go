package controller

import (
	"arsip-kontrol-backend/exception"
	"arsip-kontrol-backend/middleware"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"arsip-kontrol-backend/services"

	"github.com/gofiber/fiber/v2"
)

type AuthControllerImpl struct {
	AuthService services.AuthService
}

func NewAuthController(authService services.AuthService) AuthController {
	return &AuthControllerImpl{AuthService: authService}
}

func (c *AuthControllerImpl) Login(ctx *fiber.Ctx) error {
	var req request.UserLoginRequest
	if err := ctx.BodyParser(&req); err != nil {
		return exception.NewBadRequestError("Format permintaan tidak valid")
	}
	res, err := c.AuthService.Login(ctx.Context(), req)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *AuthControllerImpl) Me(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	res, err := c.AuthService.Me(ctx.Context(), currentUser.UserID)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}
