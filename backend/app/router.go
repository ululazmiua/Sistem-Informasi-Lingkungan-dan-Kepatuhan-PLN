package app

import (
	"arsip-kontrol-backend/controller"
	"arsip-kontrol-backend/middleware"

	"github.com/gofiber/fiber/v2"
)

type RouterControllers struct {
	Auth       controller.AuthController
	Unit       controller.UnitController
	User       controller.UserController
	Task       controller.TaskController
	Submission controller.SubmissionController
	Dashboard  controller.DashboardController
	Silink     *controller.SilinkController
}

func SetupRoutes(app *fiber.App, c RouterControllers) {
	app.Get("/health", func(ctx *fiber.Ctx) error {
		return ctx.JSON(fiber.Map{"status": "ok", "service": "SILINK API"})
	})

	api := app.Group("/api")

	// Auth
	auth := api.Group("/auth")
	auth.Post("/login", c.Auth.Login)
	auth.Get("/me", middleware.AuthMiddleware, c.Auth.Me)

	// Protected routes
	protected := api.Group("", middleware.AuthMiddleware)

	// Dashboard & Charts
	protected.Get("/dashboard/summary", c.Dashboard.Summary)
	protected.Get("/dashboard/chart", c.Dashboard.Chart)

	// Units
	protected.Get("/units", c.Unit.FindAll)
	protected.Post("/units", middleware.RequireRoles("master"), c.Unit.Create)
	protected.Patch("/units/:id", middleware.RequireRoles("master"), c.Unit.Update)
	protected.Delete("/units/:id", middleware.RequireRoles("master"), c.Unit.Delete)

	// Users (Employees) - Master only
	protected.Get("/users", middleware.RequireRoles("master"), c.User.FindAllEmployees)
	protected.Post("/users", middleware.RequireRoles("master"), c.User.Create)
	protected.Patch("/users/:id", middleware.RequireRoles("master"), c.User.Update)
	protected.Patch("/users/:id/password", middleware.RequireRoles("master"), c.User.ResetPassword)
	protected.Delete("/users/:id", middleware.RequireRoles("master"), c.User.Delete)

	// Tasks
	protected.Get("/tasks", c.Task.FindAll)
	protected.Get("/tasks/:id", c.Task.FindByID)
	protected.Post("/tasks", middleware.RequireRoles("master"), c.Task.Create)
	protected.Put("/tasks/:id/units", middleware.RequireRoles("master"), c.Task.UpdateTargetUnits)
	protected.Delete("/tasks/:id", middleware.RequireRoles("master"), c.Task.Delete)

	// Submissions (Reports & Supabase File Uploads)
	protected.Get("/submissions", c.Submission.FindAll)
	protected.Get("/submissions/:id", c.Submission.FindByID)
	protected.Post("/submissions", c.Submission.Create)
	protected.Put("/submissions/:id/resubmit", c.Submission.Resubmit)
	protected.Patch("/submissions/:id/verify", middleware.RequireRoles("master", "verifikator"), c.Submission.Verify)

	// SILINK Compliance Matrices, Neraca Limbah B3, & Checklist TPS LB3
	protected.Get("/compliance/matrix", c.Silink.GetMatrix)
	protected.Put("/compliance/schedule", middleware.RequireRoles("master"), c.Silink.UpsertSchedule)
	protected.Get("/compliance/assignments/:category", c.Silink.GetAssignment)
	protected.Put("/compliance/assignments/:category", middleware.RequireRoles("master"), c.Silink.UpdateAssignment)
	protected.Put("/compliance/documents/:category/:unitId", middleware.RequireRoles("master"), c.Silink.UpdateUnitDocuments)
	protected.Post("/compliance/upload", c.Silink.UploadReport)
	protected.Patch("/compliance/reports/:id/verify", middleware.RequireRoles("master", "verifikator"), c.Silink.VerifyReport)

	protected.Get("/neraca", c.Silink.GetNeraca)
	protected.Post("/neraca", c.Silink.SaveNeraca)
	protected.Patch("/neraca/:id/verify", middleware.RequireRoles("master", "verifikator"), c.Silink.VerifyNeraca)

	protected.Get("/tps-checklist", c.Silink.GetTPSChecklist)
	protected.Post("/tps-checklist", c.Silink.SaveTPSChecklist)
	protected.Patch("/tps-checklist/:id/verify", middleware.RequireRoles("master", "verifikator"), c.Silink.VerifyTPSChecklist)
}
