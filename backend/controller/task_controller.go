package controller

import "github.com/gofiber/fiber/v2"

type TaskController interface {
	FindAll(ctx *fiber.Ctx) error
	FindByID(ctx *fiber.Ctx) error
	Create(ctx *fiber.Ctx) error
	UpdateTargetUnits(ctx *fiber.Ctx) error
	Delete(ctx *fiber.Ctx) error
}
