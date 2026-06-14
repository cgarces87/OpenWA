import { Injectable, OnModuleInit, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { existsSync, writeFileSync } from 'fs';
import { join } from 'path';
import { User } from './entities/user.entity';
import { ApiKeyRole } from './entities/api-key.entity';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';
import { createLogger } from '../../common/services/logger.service';

const ADMIN_CREDENTIALS_FILE = join(process.cwd(), 'data', '.admin-credentials');
const SCRYPT_KEYLEN = 64;

@Injectable()
export class UserService implements OnModuleInit {
  private readonly logger = createLogger('UserService');

  constructor(
    @InjectRepository(User, 'main')
    private readonly userRepository: Repository<User>,
  ) {}

  async onModuleInit(): Promise<void> {
    const count = await this.userRepository.count();
    if (count > 0) return;

    // Seed a default admin user on first run. The generated password is written
    // to data/.admin-credentials (and logged) so it can be recovered, mirroring
    // the .api-key bootstrap flow.
    const password = process.env.ADMIN_PASSWORD || randomBytes(9).toString('base64url');
    const admin = this.userRepository.create({
      username: 'admin',
      passwordHash: this.hashPassword(password),
      role: ApiKeyRole.ADMIN,
      allowedSessions: null,
      isActive: true,
    });
    await this.userRepository.save(admin);

    try {
      writeFileSync(ADMIN_CREDENTIALS_FILE, `username: admin\npassword: ${password}\n`, 'utf-8');
    } catch (err) {
      this.logger.warn('Could not write admin credentials file', { error: String(err) });
    }

    this.logger.log('');
    this.logger.log('  👤 Default dashboard admin created:');
    this.logger.log(`     username: admin`);
    this.logger.log(`     password: ${password}`);
    this.logger.log('     (stored in data/.admin-credentials — change it after first login)');
    this.logger.log('');
  }

  // ---- password hashing (scrypt, no native deps) ----

  private hashPassword(password: string): string {
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
    return `${salt}:${hash}`;
  }

  private verifyPassword(password: string, stored: string): boolean {
    const [salt, hash] = stored.split(':');
    if (!salt || !hash) return false;
    const hashBuf = Buffer.from(hash, 'hex');
    const candidate = scryptSync(password, salt, hashBuf.length);
    return hashBuf.length === candidate.length && timingSafeEqual(hashBuf, candidate);
  }

  // ---- auth ----

  async verifyCredentials(username: string, password: string): Promise<User | null> {
    const user = await this.userRepository.findOne({ where: { username: username.toLowerCase().trim() } });
    if (!user || !user.isActive) return null;
    if (!this.verifyPassword(password, user.passwordHash)) return null;
    user.lastLoginAt = new Date();
    await this.userRepository.save(user);
    return user;
  }

  findById(id: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { id } });
  }

  // ---- admin CRUD ----

  findAll(): Promise<User[]> {
    return this.userRepository.find({ order: { createdAt: 'DESC' } });
  }

  async create(dto: CreateUserDto): Promise<User> {
    const username = dto.username.toLowerCase().trim();
    const existing = await this.userRepository.findOne({ where: { username } });
    if (existing) {
      throw new ConflictException(`User '${username}' already exists`);
    }
    const user = this.userRepository.create({
      username,
      passwordHash: this.hashPassword(dto.password),
      role: dto.role || ApiKeyRole.VIEWER,
      allowedSessions: dto.allowedSessions && dto.allowedSessions.length > 0 ? dto.allowedSessions : null,
      isActive: true,
    });
    const saved = await this.userRepository.save(user);
    this.logger.log(`User created: ${saved.username}`, { userId: saved.id, role: saved.role });
    return saved;
  }

  async update(id: string, dto: UpdateUserDto): Promise<User> {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException(`User with id '${id}' not found`);

    if (dto.password) user.passwordHash = this.hashPassword(dto.password);
    if (dto.role) user.role = dto.role;
    if (dto.allowedSessions !== undefined) {
      user.allowedSessions = dto.allowedSessions && dto.allowedSessions.length > 0 ? dto.allowedSessions : null;
    }
    if (dto.isActive !== undefined) user.isActive = dto.isActive;

    return this.userRepository.save(user);
  }

  async delete(id: string): Promise<void> {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException(`User with id '${id}' not found`);
    // Don't allow deleting the last active admin (avoid lockout)
    if (user.role === ApiKeyRole.ADMIN) {
      const admins = await this.userRepository.count({ where: { role: ApiKeyRole.ADMIN, isActive: true } });
      if (admins <= 1) {
        throw new ConflictException('Cannot delete the last admin user');
      }
    }
    await this.userRepository.remove(user);
    this.logger.log(`User deleted: ${user.username}`, { userId: id });
  }
}
