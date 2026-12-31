package main

import (
	"arsip-kontrol-backend/app"
	"arsip-kontrol-backend/controller"
	"arsip-kontrol-backend/repository"
	"arsip-kontrol-backend/services"
	"arsip-kontrol-backend/storage"
	"log"
	"os"

	"github.com/joho/godotenv"
)

func main() {
	_ = godotenv.Load()

	db := app.NewDB()
	defer db.Close()

	uploader := storage.NewSupabaseStorageFromEnv()

	unitRepo := repository.NewUnitRepository()
	userRepo := repository.NewUserRepository()
	taskRepo := repository.NewTaskRepository()
	submissionRepo := repository.NewSubmissionRepository()

	authService := services.NewAuthService(db, userRepo)
	unitService := services.NewUnitService(db, unitRepo)
	userService := services.NewUserService(db, userRepo, unitRepo)
	taskService := services.NewTaskService(db, taskRepo)
	submissionService := services.NewSubmissionService(db, submissionRepo, taskRepo, unitRepo, uploader)
	silinkRepo := repository.NewSilinkRepository()
	dashboardService := services.NewDashboardService(db, unitRepo, taskRepo, submissionRepo, silinkRepo)
	silinkService := services.NewSilinkService(db, silinkRepo, unitRepo, uploader)

	server := app.NewServer()
	app.SetupRoutes(server, app.RouterControllers{
		Auth:       controller.NewAuthController(authService),
		Unit:       controller.NewUnitController(unitService),
		User:       controller.NewUserController(userService),
		Task:       controller.NewTaskController(taskService),
		Submission: controller.NewSubmissionController(submissionService),
		Dashboard:  controller.NewDashboardController(dashboardService),
		Silink:     controller.NewSilinkController(silinkService),
	})

	port := os.Getenv("PORT")
	if port == "" {
		port = os.Getenv("APP_PORT")
	}
	if port == "" {
		port = "8080"
	}

	log.Printf("SILINK API berjalan di http://localhost:%s", port)
	if err := server.Listen(":" + port); err != nil {
		log.Fatalf("Server gagal berjalan: %v", err)
	}
}
