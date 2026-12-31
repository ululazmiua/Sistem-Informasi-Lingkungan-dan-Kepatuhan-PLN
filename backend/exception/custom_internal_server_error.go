package exception

type CustomInternalServerError struct {
	Message string
}

func NewCustomInternalServerError(message string) CustomInternalServerError {
	return CustomInternalServerError{Message: message}
}

func (e CustomInternalServerError) Error() string {
	return e.Message
}
