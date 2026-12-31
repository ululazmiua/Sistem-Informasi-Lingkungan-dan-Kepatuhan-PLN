package exception

type EmailAlreadyExistError struct {
	Message string
}

func NewEmailAlreadyExistError(message string) EmailAlreadyExistError {
	return EmailAlreadyExistError{Message: message}
}

func (e EmailAlreadyExistError) Error() string {
	return e.Message
}
