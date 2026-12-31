package controller

import "github.com/gofiber/fiber/v2"

type SubmissionController interface {
	FindAll(ctx *fiber.Ctx) error
	FindByID(ctx *fiber.Ctx) error
	Create(ctx *fiber.Ctx) error
	Resubmit(ctx *fiber.Ctx) error
	Verify(ctx *fiber.Ctx) error
}
