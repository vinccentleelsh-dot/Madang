import { Go } from "./Go";

/** 알림에서 다른 단지의 글을 열 때: 그 단지로 바꾼 뒤 보냅니다. 링크를 미리 불러오는 것만으로는 바뀌지 않아요. */
export default async function GoPage({ searchParams }: { searchParams: Promise<{ c?: string; to?: string }> }) {
  const { c, to } = await searchParams;
  return <Go complexId={typeof c === "string" ? c : ""} to={typeof to === "string" ? to : undefined} />;
}
