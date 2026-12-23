/** 화면을 그리는 단계마다 걸린 시간을 재기 위한 끼움 함수. 평소에는 아무것도 하지 않습니다. */
export type Trace = <T>(name: string, work: PromiseLike<T>) => Promise<T>;

export const passThrough: Trace = (_name, work) => Promise.resolve(work);

export class TimeoutError extends Error {
  name = "TimeoutError";
}

/** ms 안에 끝나지 않으면 TimeoutError로 실패합니다. 원래 작업은 멈추지 않습니다. */
export function withTimeout<T>(work: PromiseLike<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(`${label}: ${Math.round(ms / 1000)}초 안에 끝나지 않음`)), ms);
  });
  return Promise.race([Promise.resolve(work), limit]).finally(() => clearTimeout(timer));
}

export type Step = { name: string; ms: number; rows?: number; error?: string };

/** 단계마다 시간·행 수·오류 코드를 기록하는 Trace. 단계마다 ms 제한을 둡니다. */
export function recorder(stepLimitMs: number) {
  const steps: Step[] = [];
  const trace: Trace = async (name, work) => {
    const started = performance.now();
    const step: Step = { name, ms: -1 };
    steps.push(step);
    try {
      const value = await withTimeout(work, stepLimitMs, name);
      step.ms = Math.round(performance.now() - started);
      if (Array.isArray(value)) step.rows = value.length;
      return value;
    } catch (e) {
      step.ms = Math.round(performance.now() - started);
      const err = e as { name?: string; code?: string; cause?: { code?: string } };
      step.error = err.cause?.code ?? err.code ?? err.name ?? "error";
      throw e;
    }
  };
  return { steps, trace };
}
