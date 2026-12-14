export function buildSampleWorkflows() {
  return [
    {
      name: 'User Onboarding & Tier Routing',
      description:
        'Routes newly registered users by subscription plan, applies a brief delay, and logs a personalized onboarding action.',
      isActive: true,
      nodes: [
        {
          id: 'trigger-1',
          type: 'trigger',
          position: { x: 260, y: 40 },
          data: {
            label: 'New User Signup',
            triggerType: 'manual',
            samplePayload: {
              user: { name: 'Alex Rivera', email: 'alex@acme.io', plan: 'pro' },
            },
          },
        },
        {
          id: 'condition-1',
          type: 'condition',
          position: { x: 260, y: 180 },
          data: {
            label: 'Is Pro Plan?',
            field: 'trigger.user.plan',
            operator: 'equals',
            value: 'pro',
          },
        },
        {
          id: 'delay-1',
          type: 'delay',
          position: { x: 80, y: 340 },
          data: {
            label: 'Wait 300ms',
            durationMs: 300,
          },
        },
        {
          id: 'action-vip',
          type: 'action',
          position: { x: 80, y: 490 },
          data: {
            label: 'Provision VIP Welcome',
            actionType: 'transform',
            message: 'Provisioned Pro onboarding checklist for {{trigger.user.name}}',
            payload: {
              tier: 'pro-vip',
              recipient: '{{trigger.user.email}}',
              welcomeSent: true,
            },
          },
        },
        {
          id: 'action-standard',
          type: 'action',
          position: { x: 440, y: 340 },
          data: {
            label: 'Standard Welcome Log',
            actionType: 'log',
            message: 'Queued standard starter guide for {{trigger.user.email}}',
            payload: {
              tier: 'starter',
              recipient: '{{trigger.user.email}}',
            },
          },
        },
      ],
      edges: [
        { id: 'e-t1-c1', source: 'trigger-1', target: 'condition-1', type: 'smoothstep' },
        {
          id: 'e-c1-true',
          source: 'condition-1',
          sourceHandle: 'true',
          target: 'delay-1',
          label: 'true',
          type: 'smoothstep',
        },
        {
          id: 'e-d1-vip',
          source: 'delay-1',
          target: 'action-vip',
          type: 'smoothstep',
        },
        {
          id: 'e-c1-false',
          source: 'condition-1',
          sourceHandle: 'false',
          target: 'action-standard',
          label: 'false',
          type: 'smoothstep',
        },
      ],
    },
    {
      name: 'Public API Health Check & Alert',
      description:
        'Calls an HTTP endpoint, evaluates response status, and branches to a healthy log or incident alert formatter.',
      isActive: true,
      nodes: [
        {
          id: 'trigger-1',
          type: 'trigger',
          position: { x: 260, y: 40 },
          data: {
            label: 'Health Check Trigger',
            triggerType: 'manual',
            samplePayload: {
              service: 'checkout-api',
              targetUrl: 'https://jsonplaceholder.typicode.com/todos/1',
            },
          },
        },
        {
          id: 'http-1',
          type: 'httpRequest',
          position: { x: 260, y: 180 },
          data: {
            label: 'Probe Service Endpoint',
            method: 'GET',
            url: '{{trigger.targetUrl}}',
            headers: { Accept: 'application/json' },
            body: '',
            timeoutMs: 5000,
          },
        },
        {
          id: 'condition-1',
          type: 'condition',
          position: { x: 260, y: 330 },
          data: {
            label: 'Status < 400?',
            field: 'steps.http-1.status',
            operator: 'lt',
            value: 400,
          },
        },
        {
          id: 'action-ok',
          type: 'action',
          position: { x: 80, y: 480 },
          data: {
            label: 'Record Healthy Probe',
            actionType: 'log',
            message: 'Service {{trigger.service}} responded with HTTP {{steps.http-1.status}}',
            payload: { healthy: true, status: '{{steps.http-1.status}}' },
          },
        },
        {
          id: 'action-alert',
          type: 'action',
          position: { x: 440, y: 480 },
          data: {
            label: 'Format Incident Alert',
            actionType: 'transform',
            message: 'ALERT: {{trigger.service}} unhealthy (HTTP {{steps.http-1.status}})',
            payload: { severity: 'high', service: '{{trigger.service}}' },
          },
        },
      ],
      edges: [
        { id: 'e-t1-h1', source: 'trigger-1', target: 'http-1', type: 'smoothstep' },
        { id: 'e-h1-c1', source: 'http-1', target: 'condition-1', type: 'smoothstep' },
        {
          id: 'e-c1-ok',
          source: 'condition-1',
          sourceHandle: 'true',
          target: 'action-ok',
          label: 'true',
          type: 'smoothstep',
        },
        {
          id: 'e-c1-alert',
          source: 'condition-1',
          sourceHandle: 'false',
          target: 'action-alert',
          label: 'false',
          type: 'smoothstep',
        },
      ],
    },
    {
      name: 'Webhook Lead Enrichment Pipeline',
      description:
        'Accepts incoming webhook payloads, normalizes lead metadata, waits briefly, and outputs enriched lead data.',
      isActive: false,
      nodes: [
        {
          id: 'trigger-1',
          type: 'trigger',
          position: { x: 260, y: 40 },
          data: {
            label: 'Inbound Lead Webhook',
            triggerType: 'webhook',
            samplePayload: {
              leadName: 'Jordan Lee',
              company: 'Northstar Labs',
              score: 85,
            },
          },
        },
        {
          id: 'action-normalize',
          type: 'action',
          position: { x: 260, y: 180 },
          data: {
            label: 'Normalize Lead Payload',
            actionType: 'transform',
            message: 'Normalized lead {{trigger.leadName}} from {{trigger.company}}',
            payload: {
              fullName: '{{trigger.leadName}}',
              organization: '{{trigger.company}}',
              leadScore: '{{trigger.score}}',
            },
          },
        },
        {
          id: 'delay-1',
          type: 'delay',
          position: { x: 260, y: 320 },
          data: {
            label: 'Rate-Limit Pause',
            durationMs: 250,
          },
        },
        {
          id: 'action-finish',
          type: 'action',
          position: { x: 260, y: 460 },
          data: {
            label: 'Emit Enriched Lead',
            actionType: 'log',
            message: 'Lead ready for CRM sync: {{trigger.leadName}} ({{trigger.company}})',
            payload: { status: 'enriched' },
          },
        },
      ],
      edges: [
        { id: 'e-t1-a1', source: 'trigger-1', target: 'action-normalize', type: 'smoothstep' },
        { id: 'e-a1-d1', source: 'action-normalize', target: 'delay-1', type: 'smoothstep' },
        { id: 'e-d1-a2', source: 'delay-1', target: 'action-finish', type: 'smoothstep' },
      ],
    },
  ];
}
