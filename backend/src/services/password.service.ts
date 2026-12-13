import bcrypt from 'bcrypt';

const DEFAULT_BCRYPT_SALT_ROUNDS = 12;

export interface IPasswordService {
  hash(plainText: string): Promise<string>;
  compare(plainText: string, hash: string): Promise<boolean>;
}

export class BcryptPasswordService implements IPasswordService {
  constructor(private readonly saltRounds: number = DEFAULT_BCRYPT_SALT_ROUNDS) {}

  async hash(plainText: string): Promise<string> {
    return bcrypt.hash(plainText, this.saltRounds);
  }

  async compare(plainText: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plainText, hash);
  }
}
