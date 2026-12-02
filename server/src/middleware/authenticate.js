import { verifyAccessToken } from "../services/authService.js";

export function authenticate(req, res, next) {
  const authorization = req.get("authorization");
  const [scheme, token] = authorization?.split(" ") ?? [];

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: { message: "Authentication required." } });
  }

  try {
    const payload = verifyAccessToken(token);
    if (typeof payload === "string" || typeof payload.sub !== "string") {
      return res.status(401).json({ error: { message: "Invalid or expired token." } });
    }
    req.auth = { userId: payload.sub };
    return next();
  } catch (error) {
    if (error.name === "TokenExpiredError" || error.name === "JsonWebTokenError") {
      return res.status(401).json({ error: { message: "Invalid or expired token." } });
    }
    return next(error);
  }
}
