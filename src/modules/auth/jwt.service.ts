import { Injectable } from '@nestjs/common';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { randomBytes } from 'crypto';
import * as jwt from 'jsonwebtoken';
import { createLogger } from '../../common/services/logger.service';

const JWT_SECRET_FILE = join(process.cwd(), 'data', '.jwt-secret');
const TOKEN_TTL = '7d';

export interface JwtPayload {
  sub: string; // user id
  username: string;
  role: string;
}

@Injectable()
export class JwtService {
  private readonly logger = createLogger('JwtService');
  private readonly secret: string = this.loadSecret();

  /**
   * Resolve the signing secret: JWT_SECRET env wins; otherwise a random secret
   * is generated once and persisted to data/.jwt-secret so tokens survive
   * restarts without invalidating every session on each boot.
   */
  private loadSecret(): string {
    if (process.env.JWT_SECRET) {
      return process.env.JWT_SECRET;
    }
    try {
      if (existsSync(JWT_SECRET_FILE)) {
        const saved = readFileSync(JWT_SECRET_FILE, 'utf-8').trim();
        if (saved) return saved;
      }
      const generated = randomBytes(48).toString('hex');
      writeFileSync(JWT_SECRET_FILE, generated, 'utf-8');
      this.logger.log('Generated and stored a new JWT secret');
      return generated;
    } catch (error) {
      this.logger.warn('Could not persist JWT secret, using in-memory secret', { error: String(error) });
      return randomBytes(48).toString('hex');
    }
  }

  sign(payload: JwtPayload): string {
    return jwt.sign(payload, this.secret, { expiresIn: TOKEN_TTL });
  }

  verify(token: string): JwtPayload | null {
    try {
      return jwt.verify(token, this.secret) as JwtPayload;
    } catch {
      return null;
    }
  }
}
