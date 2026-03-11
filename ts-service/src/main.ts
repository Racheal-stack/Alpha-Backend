import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module';
import { CandidateSummaryWorker } from './candidates/candidate-summary.worker';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('TalentFlow API')
    .setDescription('Candidate document intake and async summary generation API')
    .setVersion('1.0.0')
    .addTag('candidates', 'Candidate documents and summaries')
    .addTag('health', 'Health check')
    .addServer('http://localhost:3000', 'Local environment')
    .addApiKey({ type: 'apiKey', in: 'header', name: 'x-workspace-id', description: 'Workspace ID (e.g. workspace-1)' }, 'x-workspace-id')
    .addApiKey({ type: 'apiKey', in: 'header', name: 'x-user-id', description: 'User ID (e.g. user-1)' }, 'x-user-id')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  const worker = app.get(CandidateSummaryWorker);
  worker.startProcessing();

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
}

bootstrap();
