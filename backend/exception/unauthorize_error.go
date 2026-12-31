package exception

type UnauthorizeError struct {
	Message string
}

func NewUnauthorizeError(message string) UnauthorizeError {
	return UnauthorizeError{Message: message}
}

func (e UnauthorizeError) Error() string {
	return e.Message
}
