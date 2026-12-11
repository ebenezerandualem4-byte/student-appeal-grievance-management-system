import path from 'path';
import fs from 'fs';
import { Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yamljs';

function loadOpenApiSpec(): Record<string, unknown> {
  const candidates = [
    path.resolve(process.cwd(), '../docs/openapi/openapi.yaml'),
    path.resolve(process.cwd(), 'docs/openapi/openapi.yaml'),
    path.resolve(__dirname, '../../../../docs/openapi/openapi.yaml'),
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      return YAML.load(filePath) as Record<string, unknown>;
    }
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Student Appeal & Grievance Management System API',
      version: '1.0.0',
    },
    paths: {},
  };
}

export function setupSwagger(app: Express): void {
  const spec = loadOpenApiSpec();

  app.get('/api/docs.json', (_req, res) => {
    res.status(200).json(spec);
  });

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec));
}
