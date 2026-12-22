/** A refusal the caller can act on: a code the screens have words for, and an HTTP status. */
export class ServiceError extends Error {
  /** `fields` maps each input that is wrong to its own code, so a form can show them all at once. */
  constructor(code, status, fields) {
    super(code);
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}
