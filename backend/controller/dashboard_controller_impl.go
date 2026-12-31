package controller

import (
	"arsip-kontrol-backend/middleware"
	"arsip-kontrol-backend/models/dto/response"
	"arsip-kontrol-backend/services"

	"github.com/gofiber/fiber/v2"
)

type DashboardControllerImpl struct {
	DashboardService services.DashboardService
}

func NewDashboardController(dashboardService services.DashboardService) DashboardController {
	return &DashboardControllerImpl{DashboardService: dashboardService}
}

func (c *DashboardControllerImpl) Summary(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	res, err := c.DashboardService.GetSummary(ctx.Context(), currentUser)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}

func (c *DashboardControllerImpl) Chart(ctx *fiber.Ctx) error {
	currentUser := middleware.GetCurrentUser(ctx)
	mode := ctx.Query("mode", "monthly")
	unitFilter := ctx.Query("unitId", "ALL")

	res, err := c.DashboardService.GetChartSeries(ctx.Context(), currentUser, mode, unitFilter)
	if err != nil {
		return err
	}
	return ctx.Status(fiber.StatusOK).JSON(response.WebResponse{
		Code:   fiber.StatusOK,
		Status: "OK",
		Data:   res,
	})
}
