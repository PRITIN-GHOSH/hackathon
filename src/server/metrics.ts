export interface AttemptDiagnostic {
  model: string;
  durationMs: number;
  outcome: string;
  at: string;
}

class OperationalMetricStore {
  private apiCallCount = 0;
  private invalidInputsRejected = 0;
  private duplicateInputsSkipped = 0;
  private recentAttempts: AttemptDiagnostic[] = [];

  incrementApiCalls(by = 1): number {
    this.apiCallCount += by;
    return this.apiCallCount;
  }

  incrementInvalidRejected(by = 1): number {
    this.invalidInputsRejected += by;
    return this.invalidInputsRejected;
  }

  incrementDuplicatesSkipped(by = 1): number {
    this.duplicateInputsSkipped += by;
    return this.duplicateInputsSkipped;
  }

  recordAttempt(attempt: Omit<AttemptDiagnostic, 'at'>): void {
    this.recentAttempts.push({
      ...attempt,
      at: new Date().toISOString(),
    });
    if (this.recentAttempts.length > 8) {
      this.recentAttempts.shift();
    }
  }

  snapshot() {
    return {
      apiCallCount: this.apiCallCount,
      invalidInputsRejected: this.invalidInputsRejected,
      duplicateInputsSkipped: this.duplicateInputsSkipped,
      recentAttempts: [...this.recentAttempts],
    };
  }
}

export const metricsStore = new OperationalMetricStore();
