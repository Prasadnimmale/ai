export const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'JARVIS AI Assistant API',
    version: '1.0.0',
    description:
      'REST API & Socket.IO Hub for JARVIS – Personal AI Voice & Windows Desktop Automation Assistant (English & Telugu-English).',
  },
  servers: [{ url: 'http://localhost:5000/api', description: 'Local Development Server' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        summary: 'Check backend, MySQL, AI engine, and local desktop agent health',
        security: [],
        responses: { '200': { description: 'Health snapshot' } },
      },
    },
    '/auth/register': {
      post: {
        summary: 'Register a new user account and seed default allowlists',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', example: 'Sai' },
                  email: { type: 'string', example: 'sai@example.com' },
                  password: { type: 'string', example: 'StrongPass123' },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'User created with JWT token' } },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Authenticate and receive a JWT token',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'sai@example.com' },
                  password: { type: 'string', example: 'StrongPass123' },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Authenticated user and JWT token' } },
      },
    },
    '/auth/me': {
      get: {
        summary: 'Get authenticated user profile',
        responses: { '200': { description: 'Current user profile' } },
      },
    },
    '/chat/conversations': {
      get: { summary: 'List user conversations', responses: { '200': { description: 'Conversations list' } } },
      post: { summary: 'Create a new conversation', responses: { '201': { description: 'Conversation created' } } },
    },
    '/chat/conversations/{id}/messages': {
      get: {
        summary: 'Get all messages in a conversation',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Messages list' } },
      },
    },
    '/chat/message': {
      post: {
        summary: 'Send a natural-language text or voice command to JARVIS',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['message'],
                properties: {
                  conversationId: { type: 'string', format: 'uuid' },
                  message: { type: 'string', example: 'YouTube lo Java tutorials search cheyi' },
                  inputMode: { type: 'string', enum: ['text', 'voice'], default: 'text' },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Structured action plan and execution result' } },
      },
    },
    '/chat/commands/{id}/confirm': {
      post: {
        summary: 'Approve or reject a pending sensitive command',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['approved'],
                properties: { approved: { type: 'boolean' } },
              },
            },
          },
        },
        responses: { '200': { description: 'Confirmation execution result' } },
      },
    },
    '/dashboard/overview': {
      get: {
        summary: 'Get command metrics, recent activities, voice history, and service health',
        responses: { '200': { description: 'Dashboard overview' } },
      },
    },
    '/dashboard/logs': {
      get: {
        summary: 'Get filtered automation and security logs',
        parameters: [
          { name: 'level', in: 'query', schema: { type: 'string', enum: ['info', 'warn', 'error', 'security'] } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
        ],
        responses: { '200': { description: 'Automation logs' } },
      },
    },
    '/dashboard/emergency-stop': {
      post: {
        summary: 'Immediately abort all active desktop/browser automations',
        responses: { '200': { description: 'Emergency stop status' } },
      },
    },
    '/settings': {
      get: { summary: 'Fetch settings, approved websites, and approved applications', responses: { '200': { description: 'Settings bundle' } } },
      patch: { summary: 'Update assistant, voice, AI provider, and security settings', responses: { '200': { description: 'Updated settings' } } },
    },
    '/settings/websites': {
      post: { summary: 'Add an approved website to the allowlist', responses: { '201': { description: 'Website added' } } },
    },
    '/settings/applications': {
      post: { summary: 'Add an approved Windows application or folder to the allowlist', responses: { '201': { description: 'Application added' } } },
    },
  },
};
