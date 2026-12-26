import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import { StorageService, type StorageUploadScope } from './storage.service';

@UseGuards(JwtAuthGuard)
@Controller('storage')
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Post('signed-upload')
  createSignedUpload(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body()
    body: {
      scope: StorageUploadScope;
      businessId?: string;
      fileName: string;
    },
  ) {
    return this.storage.createSignedUploadUrl(user.userId, body);
  }

  @Post('signed-download')
  createSignedDownload(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() body: { storagePath: string; expiresInSeconds?: number },
  ) {
    return this.storage.createSignedDownloadUrl(user.userId, body);
  }
}
