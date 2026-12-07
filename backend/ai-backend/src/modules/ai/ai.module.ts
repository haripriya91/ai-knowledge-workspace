import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { StorageModule } from '../../common/storage/storage.module';
import { PdfExtractorService } from './pdf-extractor.service';
@Module({ imports: [StorageModule], controllers: [AiController], providers: [AiService, PdfExtractorService], exports: [AiService, PdfExtractorService] })
export class AiModule {}
