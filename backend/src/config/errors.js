// Error dengan kode HTTP, supaya route bisa menjawab "400 Bad Request", "404 Not Found", dst.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
