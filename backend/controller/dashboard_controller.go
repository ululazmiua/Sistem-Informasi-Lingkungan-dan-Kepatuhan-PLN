package controller

import "github.com/gofiber/fiber/v2"

type DashboardController interface {
	Summary(ctx *fiber.Ctx) error
	Chart(ctx *fiber.Ctx) error
}
