package request

type SubmissionVerifyRequest struct {
	Decision string `json:"decision"` // DISETUJUI | REVISI
	Note     string `json:"note"`
}
