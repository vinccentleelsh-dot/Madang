import "server-only";
import { and, eq, isNull, or, sql, type AnyColumn } from "drizzle-orm";
import { tokenHash } from "./seal";

/** 공유 링크 찾기. 해시가 아직 없는 예전 줄만 저장된 글자와 바로 비교합니다. */
export const byToken = (hashCol: AnyColumn, tokenCol: AnyColumn, token: string) =>
  or(eq(hashCol, tokenHash(token)), and(isNull(hashCol), sql`${tokenCol} = ${token}`));
