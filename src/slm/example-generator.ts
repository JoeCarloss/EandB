import type { Db } from '../db/types';

export interface Example {
  text: string;
  koGloss: string;
}

/** SLM 생성에 필요한 나머지 정보(CEFR, 관련 표현 등)는 M6에서 추가한다. docs/SPEC.md 7절 참고. */
export interface ExampleRequest {
  lexemeId: number;
}

/** 레슨 플레이어는 이 인터페이스만 안다. SLM이 있든 없든 같은 코드로 동작한다. */
export interface ExampleGenerator {
  generate(request: ExampleRequest): Promise<Example>;
}

/**
 * 검수를 마친 예문을 돌려준다. 빌드 검증이 예문이 있음을 보장한다.
 * 검수 전 예문은 개발용 빌드로 만든 콘텐츠에서만 보여준다.
 */
export class FallbackGenerator implements ExampleGenerator {
  constructor(private readonly db: Db) {}

  async generate({ lexemeId }: ExampleRequest): Promise<Example> {
    const example = await this.db.getFirstAsync<Example>(
      `SELECT text, ko_gloss AS koGloss FROM content.usage_example
       WHERE lexeme_id = ?
         AND (status = 'published' OR EXISTS (SELECT 1 FROM content.meta WHERE key = 'unapproved'))
       ORDER BY status = 'published' DESC, id LIMIT 1`,
      [lexemeId],
    );
    if (!example) throw new Error(`표현 ${lexemeId}의 예문이 없음`);
    return example;
  }
}
