package exception

import (
	"arsip-kontrol-backend/models/dto/response"
	"errors"

	"github.com/gofiber/fiber/v2"
)

func ErrorHandler(ctx *fiber.Ctx, err error) error {
	var badRequest BadRequestError
	if errors.As(err, &badRequest) {
		return ctx.Status(fiber.StatusBadRequest).JSON(response.WebResponse{
			Code:   fiber.StatusBadRequest,
			Status: "BAD_REQUEST",
			Data:   badRequest.Message,
		})
	}

	var invalidCreds InvalidEmailPasswordError
	if errors.As(err, &invalidCreds) {
		return ctx.Status(fiber.StatusUnauthorized).JSON(response.WebResponse{
			Code:   fiber.StatusUnauthorized,
			Status: "UNAUTHORIZED",
			Data:   invalidCreds.Message,
		})
	}

	var unauth UnauthorizeError
	if errors.As(err, &unauth) {
		return ctx.Status(fiber.StatusUnauthorized).JSON(response.WebResponse{
			Code:   fiber.StatusUnauthorized,
			Status: "UNAUTHORIZED",
			Data:   unauth.Message,
		})
	}

	var forbidden ForbiddenError
	if errors.As(err, &forbidden) {
		return ctx.Status(fiber.StatusForbidden).JSON(response.WebResponse{
			Code:   fiber.StatusForbidden,
			Status: "FORBIDDEN",
			Data:   forbidden.Message,
		})
	}

	var notFound NotFoundError
	if errors.As(err, &notFound) {
		return ctx.Status(fiber.StatusNotFound).JSON(response.WebResponse{
			Code:   fiber.StatusNotFound,
			Status: "NOT_FOUND",
			Data:   notFound.Message,
		})
	}

	var conflict EmailAlreadyExistError
	if errors.As(err, &conflict) {
		return ctx.Status(fiber.StatusConflict).JSON(response.WebResponse{
			Code:   fiber.StatusConflict,
			Status: "CONFLICT",
			Data:   conflict.Message,
		})
	}

	var internalErr CustomInternalServerError
	if errors.As(err, &internalErr) {
		return ctx.Status(fiber.StatusInternalServerError).JSON(response.WebResponse{
			Code:   fiber.StatusInternalServerError,
			Status: "INTERNAL_SERVER_ERROR",
			Data:   internalErr.Message,
		})
	}

	var fiberErr *fiber.Error
	if errors.As(err, &fiberErr) {
		return ctx.Status(fiberErr.Code).JSON(response.WebResponse{
			Code:   fiberErr.Code,
			Status: "ERROR",
			Data:   fiberErr.Message,
		})
	}

	return ctx.Status(fiber.StatusInternalServerError).JSON(response.WebResponse{
		Code:   fiber.StatusInternalServerError,
		Status: "INTERNAL_SERVER_ERROR",
		Data:   err.Error(),
	})
}
