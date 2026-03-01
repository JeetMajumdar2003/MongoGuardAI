import { Router } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config.js";

export const createAuthRouter = (): Router => {
  const router = Router();

  router.post("/login", (req, res) => {
    const { username, password } = req.body as { username?: string; password?: string };

    if (!username || !password) {
      res.status(400).json({ error: "Username and password are required" });
      return;
    }

    // Simple credential check (env-configured)
    if (username !== config.authUsername || password !== config.authPassword) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }

    const secret = config.jwtSecret || "mongoguard-dev-secret";
    const token = jwt.sign({ username }, secret, { expiresIn: "24h" });

    res.json({
      token,
      user: { username },
      expiresIn: 86400,
    });
  });

  router.get("/verify", (req, res) => {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      res.status(401).json({ valid: false });
      return;
    }

    const token = header.slice(7);
    const secret = config.jwtSecret || "mongoguard-dev-secret";

    try {
      const payload = jwt.verify(token, secret) as { username: string };
      res.json({ valid: true, user: { username: payload.username } });
    } catch {
      res.status(401).json({ valid: false });
    }
  });

  return router;
};
