/**
 * Unit & Integration tests for Platform Health Dashboard (Phase 02B).
 */

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as platformHealthService from '../services/platformHealthService';
import { PlatformHealthDashboard } from '../components/PlatformHealthDashboard';
import { HealthStatusBadge } from '../components/HealthStatusBadge';
import { ServiceHealthCard } from '../components/ServiceHealthCard';
import { Database } from 'lucide-react';
import type { PlatformHealthResponse } from '../types/platformHealth';

vi.mock('../services/platformHealthService');

const mockHealthData: PlatformHealthResponse = {
  status: 'healthy',
  checked_at: '2026-10-03T07:15:00.000Z',
  duration_ms: 12.4,
  environment: 'development',
  system: {
    python_version: '3.14.4',
    django_version: '6.0.8',
    server_time: '2026-10-03T07:15:00.000Z',
  },
  services: {
    database: {
      status: 'healthy',
      latency_ms: 0.8,
      engine: 'postgresql',
      message: 'Database query verified.',
    },
    redis: {
      status: 'healthy',
      latency_ms: 1.5,
      endpoint: 'redis://127.0.0.1:6379/0',
      message: 'Redis ping successful.',
    },
    celery: {
      status: 'healthy',
      mode: 'distributed',
      workers_count: 2,
      workers: ['celery@worker-1', 'celery@worker-2'],
      message: '2 active worker(s) responsive.',
    },
    websockets: {
      status: 'healthy',
      backend: 'channels_redis.core.RedisChannelLayer',
      latency_ms: 2.1,
      message: 'Channel layer message transport verified.',
    },
    storage: {
      status: 'healthy',
      backend: 'FileSystemStorage',
      latency_ms: 0.5,
      message: 'Storage read/write/delete cycle verified.',
    },
  },
};

describe('Phase 02B - Platform Health Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('HealthStatusBadge', () => {
    it('renders healthy badge with proper status role and style', () => {
      render(<HealthStatusBadge status="healthy" />);
      expect(screen.getByRole('status')).toHaveTextContent('Healthy');
    });

    it('renders degraded badge with custom label', () => {
      render(<HealthStatusBadge status="degraded" label="Worker Warning" />);
      expect(screen.getByRole('status')).toHaveTextContent('Worker Warning');
    });

    it('renders unhealthy badge with proper styling', () => {
      render(<HealthStatusBadge status="unhealthy" />);
      expect(screen.getByRole('status')).toHaveTextContent('Unhealthy');
    });
  });

  describe('ServiceHealthCard', () => {
    it('renders service telemetry and details properly', () => {
      render(
        <ServiceHealthCard
          title="Relational Database"
          subtitle="PostgreSQL Primary Storage"
          icon={Database}
          iconGradient="from-cyan-500 to-blue-600"
          status="healthy"
          latencyMs={4.2}
          message="Connection pool healthy"
          details={[
            { label: 'Engine', value: 'POSTGRESQL' },
            { label: 'Active Pool', value: '10 connections' },
          ]}
        />
      );

      expect(screen.getByText('Relational Database')).toBeInTheDocument();
      expect(screen.getByText('PostgreSQL Primary Storage')).toBeInTheDocument();
      expect(screen.getByText('4.2 ms')).toBeInTheDocument();
      expect(screen.getByText('POSTGRESQL')).toBeInTheDocument();
      expect(screen.getByText('Connection pool healthy')).toBeInTheDocument();
    });
  });

  describe('PlatformHealthDashboard', () => {
    it('renders loading state initially', () => {
      vi.mocked(platformHealthService.getPlatformHealth).mockReturnValue(
        new Promise(() => {}) // Pending promise
      );

      render(
        <MemoryRouter>
          <PlatformHealthDashboard />
        </MemoryRouter>
      );

      expect(
        screen.getByText(/Probing infrastructure health across dependencies/i)
      ).toBeInTheDocument();
    });

    it('renders full operational dashboard when health data is returned', async () => {
      vi.mocked(platformHealthService.getPlatformHealth).mockResolvedValue(
        mockHealthData
      );

      render(
        <MemoryRouter>
          <PlatformHealthDashboard />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('All Systems Fully Operational')).toBeInTheDocument();
      });

      // Environment & Metrics
      expect(screen.getAllByText('development')[0]).toBeInTheDocument();
      expect(screen.getByText('12.4 ms')).toBeInTheDocument();

      // Subsystem Cards
      expect(screen.getByText('Relational Database')).toBeInTheDocument();
      expect(screen.getByText('Redis Broker & Cache')).toBeInTheDocument();
      expect(screen.getByText('Celery Worker Cluster')).toBeInTheDocument();
      expect(screen.getByText('WebSocket & Channels')).toBeInTheDocument();
      expect(screen.getByText('File & Media Storage')).toBeInTheDocument();
      expect(screen.getByText('Server Runtime Environment')).toBeInTheDocument();

      // Runtime information
      expect(screen.getByText('3.14.4')).toBeInTheDocument();
      expect(screen.getByText('6.0.8')).toBeInTheDocument();
    });

    it('renders degraded status banner when system is degraded', async () => {
      const degradedData: PlatformHealthResponse = {
        ...mockHealthData,
        status: 'degraded',
        services: {
          ...mockHealthData.services,
          celery: {
            status: 'degraded',
            mode: 'distributed',
            workers_count: 0,
            workers: [],
            message: 'No active Celery workers detected.',
          },
        },
      };

      vi.mocked(platformHealthService.getPlatformHealth).mockResolvedValue(
        degradedData
      );

      render(
        <MemoryRouter>
          <PlatformHealthDashboard />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(
          screen.getByText('Operational With Degraded Dependencies')
        ).toBeInTheDocument();
      });

      expect(screen.getByText('0 Workers Active')).toBeInTheDocument();
    });

    it('handles manual refresh click', async () => {
      vi.mocked(platformHealthService.getPlatformHealth).mockResolvedValue(
        mockHealthData
      );

      render(
        <MemoryRouter>
          <PlatformHealthDashboard />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('All Systems Fully Operational')).toBeInTheDocument();
      });

      const refreshButton = screen.getByRole('button', {
        name: 'Refresh platform health now',
      });
      fireEvent.click(refreshButton);

      expect(platformHealthService.getPlatformHealth).toHaveBeenCalledTimes(2);
    });

    it('renders error state with retry button on network failure', async () => {
      vi.mocked(platformHealthService.getPlatformHealth).mockRejectedValue(
        new Error('Network connectivity lost')
      );

      render(
        <MemoryRouter>
          <PlatformHealthDashboard />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText('Platform Health Query Failed')).toBeInTheDocument();
      });

      expect(screen.getByText('Network connectivity lost')).toBeInTheDocument();
      const retryButton = screen.getByRole('button', { name: /Retry Health Diagnostic/i });
      expect(retryButton).toBeInTheDocument();

      // Clicking retry triggers refetch
      vi.mocked(platformHealthService.getPlatformHealth).mockResolvedValue(
        mockHealthData
      );
      fireEvent.click(retryButton);

      await waitFor(() => {
        expect(screen.getByText('All Systems Fully Operational')).toBeInTheDocument();
      });
    });

    it('opens diagnostic inspector modal when Inspect button is clicked', async () => {
      const degradedWithFailure: PlatformHealthResponse = {
        ...mockHealthData,
        status: 'degraded',
        services: {
          ...mockHealthData.services,
          celery: {
            status: 'degraded',
            mode: 'distributed',
            workers_count: 0,
            workers: [],
            message: 'No active Celery workers detected.',
            failure_details: {
              error_type: 'NoActiveWorkers',
              error_message: 'Celery broker responded, but 0 workers replied.',
              remediation_hint: 'Start the worker daemon: celery -A config worker --loglevel=INFO',
            },
          },
        },
        history: [
          {
            checked_at: '2026-10-03T07:15:00.000Z',
            status: 'degraded',
            duration_ms: 25.1,
            services: {
              database: 'healthy',
              redis: 'healthy',
              celery: 'degraded',
              websockets: 'healthy',
              storage: 'healthy',
            },
          },
        ],
      };

      vi.mocked(platformHealthService.getPlatformHealth).mockResolvedValue(
        degradedWithFailure
      );

      render(
        <MemoryRouter>
          <PlatformHealthDashboard />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(
          screen.getByText('Operational With Degraded Dependencies')
        ).toBeInTheDocument();
      });

      // Timeline is rendered
      expect(screen.getByText('Operational Monitoring & Diagnostic Timeline')).toBeInTheDocument();
      expect(screen.getByText('1 Snapshot(s)')).toBeInTheDocument();

      // Click Inspect on Celery card
      const inspectButtons = screen.getAllByRole('button', { name: /Inspect Celery/i });
      fireEvent.click(inspectButtons[0]);

      // Diagnostic modal is open
      expect(screen.getByText('Celery Worker Cluster Diagnostics')).toBeInTheDocument();
      expect(screen.getByText('NoActiveWorkers Detected')).toBeInTheDocument();
      expect(screen.getByText(/Start the worker daemon/i)).toBeInTheDocument();

      // Close modal
      const doneButton = screen.getByRole('button', { name: 'Done' });
      fireEvent.click(doneButton);
      expect(screen.queryByText('Celery Worker Cluster Diagnostics')).not.toBeInTheDocument();
    });
  });
});
