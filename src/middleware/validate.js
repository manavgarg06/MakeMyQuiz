export const validate = (schema) => {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(422).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request payload validation failed.',
          errors: result.error.errors.map(e => ({ path: e.path.join('.'), message: e.message }))
        }
      });
    }
    req.body = result.data;
    next();
  };
};

export default validate;
