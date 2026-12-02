export function validate(schemas) {
  return (req, res, next) => {
    for (const [source, schema] of Object.entries(schemas)) {
      const result = schema.safeParse(req[source]);
      if (!result.success) {
        return res.status(400).json({
          error: {
            message: "Invalid request data.",
            details: result.error.issues.map((issue) => ({
              field: issue.path.join("."),
              message: issue.message,
            })),
          },
        });
      }
      req.validated ??= {};
      req.validated[source] = result.data;
    }
    return next();
  };
}
