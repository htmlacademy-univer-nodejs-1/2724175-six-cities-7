import { errors, jwtVerify, SignJWT } from 'jose';
import { isMongoId } from 'class-validator';

const ALGORITHM = 'HS256';
const ISSUER = 'six-cities';
const TOKEN_TTL_SECONDS = 24 * 60 * 60;
const AUDIENCE = 'six-cities-api';

export class AccessToken {
  private readonly key: Uint8Array;

  constructor(secret: string) {
    this.key = new TextEncoder().encode(secret);
  }

  public async sign(userId: string): Promise<string> {
    const issuedAt = Math.floor(Date.now() / 1000);
    return new SignJWT({ sub: userId, iss: ISSUER, aud: AUDIENCE, iat: issuedAt, exp: issuedAt + TOKEN_TTL_SECONDS })
      .setProtectedHeader({ alg: ALGORITHM, typ: 'JWT' })
      .sign(this.key);
  }

  public async verify(token: string): Promise<string | undefined> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: [ALGORITHM], issuer: ISSUER, audience: AUDIENCE, typ: 'JWT',
        requiredClaims: ['sub', 'iat', 'exp']
      });
      return payload.sub && isMongoId(payload.sub) ? payload.sub : undefined;
    } catch (error) {
      if (error instanceof errors.JOSEError) {
        return undefined;
      }
      throw error;
    }
  }
}
