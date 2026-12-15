import { escapeHtml, getRatingTierColorDark, getRatingTierName } from './utils';
import type { SubmissionEmbedData } from './submissionData';
import { getStatusColor } from './submissionData';
import type { ContestEmbedData } from './contestData';
import { getContestTypeColor } from './contestData';
import type { ProblemEmbedData } from './problemData';

export interface UserEmbedData {
    id: number;
    name: string;
    country: string;
    algoRating: number;
    heuristicRating: number;
    maxAlgoRating: number | null;
    maxHeuristicRating: number | null;
    contestCount: number;
    acCount: number;
}

export interface UserEmbedRenderOptions {
    /** ページの canonical な絶対URL (例: https://fxatcoder.jp/user/chokudai) */
    canonicalUrl: string;
    /** OG画像の絶対URL */
    imageUrl: string;
    /** メインサイト上でこのユーザーを開くURL。設定されていれば人間向けページにリンクを出す */
    atcoderUserUrl: string;
    siteName: string;
    /** 大きく扱うレーティング種別 */
    ratingType: 'algorithm' | 'heuristic';
}

function formatRatingLine(label: string, rating: number, maxRating: number | null): string {
    if (rating < 0) return '';
    const highest = maxRating !== null && maxRating !== rating ? ` (Highest: ${maxRating})` : '';
    return `${label}: ${rating}${highest}`;
}

export function buildUserEmbedDescription(user: UserEmbedData): string {
    const lines: string[] = [];
    const algoLine = formatRatingLine('Algorithm', user.algoRating, user.maxAlgoRating);
    const heuristicLine = formatRatingLine('Heuristic', user.heuristicRating, user.maxHeuristicRating);
    if (algoLine) lines.push(algoLine);
    if (heuristicLine) lines.push(heuristicLine);
    const stats: string[] = [];
    if (user.contestCount > 0) stats.push(`${user.contestCount} contests`);
    if (user.acCount > 0) stats.push(`${user.acCount} AC`);
    if (user.country && user.country !== 'Unknown' && user.country !== 'XX') stats.push(user.country);
    if (stats.length > 0) lines.push(stats.join(' / '));
    return lines.join('\n');
}

export function buildUserEmbedTitle(user: UserEmbedData, ratingType: 'algorithm' | 'heuristic' = 'algorithm'): string {
    const rating = ratingType === 'heuristic' ? user.heuristicRating : user.algoRating;
    if (rating >= 0) {
        const label = ratingType === 'heuristic' ? 'Heuristic Rating' : 'AtCoder Rating';
        return `${user.name} — ${label} ${rating}`;
    }
    return `${user.name} — AtCoder User`;
}

/**
 * ユーザーページのHTMLを組み立てる。
 * head にはクローラー向けの OGP/Twitter Card メタタグ、
 * body には人間向けの簡易プロフィールを出す (クローラーは body を見ない)。
 */
export function buildUserEmbedHtml(user: UserEmbedData, options: UserEmbedRenderOptions): string {
    const isHeuristic = options.ratingType === 'heuristic';
    const displayRating = isHeuristic ? user.heuristicRating : user.algoRating;
    const title = buildUserEmbedTitle(user, options.ratingType);
    const description = buildUserEmbedDescription(user);
    const tierColor = getRatingTierColorDark(Math.max(0, displayRating));
    const tierName = getRatingTierName(Math.max(0, displayRating));

    const eTitle = escapeHtml(title);
    const eDescription = escapeHtml(description);
    const eCanonical = escapeHtml(options.canonicalUrl);
    const eImage = escapeHtml(options.imageUrl);
    const eSiteName = escapeHtml(options.siteName);
    const eName = escapeHtml(user.name);

    const heuristicBlock =
        !isHeuristic && user.heuristicRating >= 0
            ? `<div class="stat"><span class="stat-label">Heuristic</span><span class="stat-value">${user.heuristicRating}</span></div>`
            : '';
    const algoBlock =
        isHeuristic && user.algoRating >= 0
            ? `<div class="stat"><span class="stat-label">Algorithm</span><span class="stat-value">${user.algoRating}</span></div>`
            : '';
    const displayMaxRating = isHeuristic ? user.maxHeuristicRating : user.maxAlgoRating;
    const highestBlock =
        displayMaxRating !== null
            ? `<div class="stat"><span class="stat-label">Highest</span><span class="stat-value">${displayMaxRating}</span></div>`
            : '';
    const mainLink = `<a class="main-link" href="${escapeHtml(options.atcoderUserUrl)}">Open on atcoder.jp &rarr;</a>`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${eTitle}</title>
<meta name="description" content="${eDescription}" />
<link rel="canonical" href="${eCanonical}" />
<meta property="og:title" content="${eTitle}" />
<meta property="og:description" content="${eDescription}" />
<meta property="og:type" content="profile" />
<meta property="og:url" content="${eCanonical}" />
<meta property="og:site_name" content="${eSiteName}" />
<meta property="og:image" content="${eImage}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="profile:username" content="${eName}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${eTitle}" />
<meta name="twitter:description" content="${eDescription}" />
<meta name="twitter:image" content="${eImage}" />
<meta name="theme-color" content="${tierColor}" />
<style>
  body { margin: 0; background: #000; color: #ededed; font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; }
  .card { width: min(480px, calc(100% - 48px)); border: 1px solid #2a2a2a; border-radius: 16px; background: #0a0a0a; padding: 36px; }
  .tier-bar { width: 48px; height: 4px; border-radius: 2px; background: ${tierColor}; margin-bottom: 24px; }
  h1 { margin: 0; font-size: 32px; letter-spacing: -0.03em; }
  .tier { color: #a1a1a1; font-size: 14px; margin-top: 4px; }
  .rating { font-size: 56px; font-weight: 700; letter-spacing: -0.04em; color: ${tierColor}; margin: 24px 0 8px; }
  .stats { display: flex; gap: 32px; margin-top: 20px; flex-wrap: wrap; }
  .stat-label { display: block; color: #707070; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; }
  .stat-value { font-size: 20px; font-weight: 600; }
  .main-link { display: inline-block; margin-top: 28px; color: #ededed; font-size: 14px; text-decoration: none; border: 1px solid #2a2a2a; border-radius: 8px; padding: 10px 16px; }
  .main-link:hover { border-color: #4d4d4d; background: #111; }
  .brand { margin-top: 28px; color: #707070; font-size: 12px; }
</style>
</head>
<body>
  <main class="card">
    <div class="tier-bar"></div>
    <h1>${eName}</h1>
    <div class="tier">${tierName} / AtCoder User</div>
    <div class="rating">${displayRating >= 0 ? displayRating : '-'}</div>
    <div class="stats">
      ${highestBlock}
      ${heuristicBlock}
      ${algoBlock}
      <div class="stat"><span class="stat-label">Contests</span><span class="stat-value">${user.contestCount}</span></div>
      <div class="stat"><span class="stat-label">AC</span><span class="stat-value">${user.acCount}</span></div>
    </div>
    ${mainLink}
    <div class="brand">${eSiteName}</div>
  </main>
</body>
</html>`;
}

/** ユーザーが見つからなかった場合の簡易HTML */
export function buildNotFoundHtml(name: string, siteName: string): string {
    const eName = escapeHtml(name);
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>User not found — ${escapeHtml(siteName)}</title>
<meta property="og:title" content="User not found" />
<meta property="og:description" content="AtCoder user &quot;${eName}&quot; was not found." />
<meta name="theme-color" content="#808080" />
<style>body{margin:0;background:#000;color:#ededed;font-family:ui-sans-serif,system-ui,sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh}main{text-align:center}h1{font-size:28px}p{color:#a1a1a1}</style>
</head>
<body><main><h1>User not found</h1><p>AtCoder user &quot;${eName}&quot; was not found.</p></main></body>
</html>`;
}

/* ───────────────────────── submission ───────────────────────── */

export function formatSubmissionDateTime(date: Date): string {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Tokyo',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
    return `${get('year')}/${get('month')}/${get('day')} ${get('hour')}:${get('minute')} JST`;
}

export function buildSubmissionEmbedTitle(sub: SubmissionEmbedData): string {
    return `${sub.userName} — ${sub.status} on ${sub.taskId}`;
}

export function buildSubmissionEmbedDescription(sub: SubmissionEmbedData): string {
    const firstLine = `${sub.status} — ${sub.taskId} (${sub.contestTitle})`;
    const details: string[] = [];
    if (sub.language) details.push(sub.language);
    details.push(`Score: ${sub.score}`);
    if (sub.time >= 0) details.push(`${sub.time} ms`);
    if (sub.memory >= 0) details.push(`${sub.memory} KB`);
    details.push(`Code: ${sub.codeLength} B`);
    const thirdLine = `by ${sub.userName} — ${formatSubmissionDateTime(sub.datetime)}`;
    return [firstLine, details.join(' / '), thirdLine].join('\n');
}

export interface SubmissionEmbedRenderOptions {
    canonicalUrl: string;
    imageUrl: string;
    /** ブラウザのリダイレクト先 (atcoder.jp の提出ページ) */
    atcoderUrl: string;
    siteName: string;
}

/** 提出ページのHTML。headはクローラー向けメタタグ、bodyは人間向けの簡易表示。 */
export function buildSubmissionEmbedHtml(sub: SubmissionEmbedData, options: SubmissionEmbedRenderOptions): string {
    const title = buildSubmissionEmbedTitle(sub);
    const description = buildSubmissionEmbedDescription(sub);
    const statusColor = getStatusColor(sub.status);

    const eTitle = escapeHtml(title);
    const eDescription = escapeHtml(description);
    const eCanonical = escapeHtml(options.canonicalUrl);
    const eImage = escapeHtml(options.imageUrl);
    const eSiteName = escapeHtml(options.siteName);
    const eUserName = escapeHtml(sub.userName);
    const eTaskId = escapeHtml(sub.taskId);
    const eContestTitle = escapeHtml(sub.contestTitle);
    const eLanguage = escapeHtml(sub.language);
    const eAtcoderUrl = escapeHtml(options.atcoderUrl);

    const timeText = sub.time >= 0 ? `${sub.time} ms` : '-';
    const memoryText = sub.memory >= 0 ? `${sub.memory} KB` : '-';

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${eTitle}</title>
<meta name="description" content="${eDescription}" />
<link rel="canonical" href="${eCanonical}" />
<meta property="og:title" content="${eTitle}" />
<meta property="og:description" content="${eDescription}" />
<meta property="og:type" content="article" />
<meta property="og:url" content="${eCanonical}" />
<meta property="og:site_name" content="${eSiteName}" />
<meta property="og:image" content="${eImage}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${eTitle}" />
<meta name="twitter:description" content="${eDescription}" />
<meta name="twitter:image" content="${eImage}" />
<meta name="theme-color" content="${statusColor}" />
<style>
  body { margin: 0; background: #000; color: #ededed; font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; }
  .card { width: min(520px, calc(100% - 48px)); border: 1px solid #2a2a2a; border-radius: 16px; background: #0a0a0a; padding: 36px; }
  .status-bar { width: 48px; height: 4px; border-radius: 2px; background: ${statusColor}; margin-bottom: 24px; }
  h1 { margin: 0; font-size: 28px; letter-spacing: -0.03em; }
  .status { display: inline-block; font-size: 40px; font-weight: 700; color: ${statusColor}; margin: 20px 0 4px; }
  table { width: 100%; margin-top: 20px; border-collapse: collapse; font-size: 14px; }
  td { padding: 8px 0; border-bottom: 1px solid #1c1c1c; }
  td:first-child { color: #707070; }
  td:last-child { text-align: right; }
  .main-link { display: inline-block; margin-top: 24px; color: #ededed; font-size: 14px; text-decoration: none; border: 1px solid #2a2a2a; border-radius: 8px; padding: 10px 16px; }
  .main-link:hover { border-color: #4d4d4d; background: #111; }
  .brand { margin-top: 28px; color: #707070; font-size: 12px; }
</style>
</head>
<body>
  <main class="card">
    <div class="status-bar"></div>
    <h1>${eUserName}&rsquo;s submission</h1>
    <div class="status">${escapeHtml(sub.status)}</div>
    <table>
      <tr><td>Problem</td><td>${eTaskId}</td></tr>
      <tr><td>Contest</td><td>${eContestTitle}</td></tr>
      <tr><td>Language</td><td>${eLanguage}</td></tr>
      <tr><td>Score</td><td>${sub.score}</td></tr>
      <tr><td>Time</td><td>${timeText}</td></tr>
      <tr><td>Memory</td><td>${memoryText}</td></tr>
      <tr><td>Code Length</td><td>${sub.codeLength} B</td></tr>
      <tr><td>Date</td><td>${escapeHtml(formatSubmissionDateTime(sub.datetime))}</td></tr>
    </table>
    <a class="main-link" href="${eAtcoderUrl}">Open on atcoder.jp &rarr;</a>
    <div class="brand">${eSiteName}</div>
  </main>
</body>
</html>`;
}

/** 見つからなかった場合の簡易HTML (汎用) */
export function buildSimpleNotFoundHtml(type: string, id: string, siteName: string): string {
    const eId = escapeHtml(id);
    const eType = escapeHtml(type);
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${eType} not found — ${escapeHtml(siteName)}</title>
<meta property="og:title" content="${eType} not found" />
<meta property="og:description" content="${eType} &quot;${eId}&quot; was not found." />
<meta name="theme-color" content="#808080" />
<style>body{margin:0;background:#000;color:#ededed;font-family:ui-sans-serif,system-ui,sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh}main{text-align:center}h1{font-size:28px}p{color:#a1a1a1}</style>
</head>
<body><main><h1>${eType} not found</h1><p>${eType} &quot;${eId}&quot; was not found.</p></main></body>
</html>`;
}

/** 提出が見つからなかった場合の簡易HTML */
export function buildSubmissionNotFoundHtml(id: string, siteName: string): string {
    return buildSimpleNotFoundHtml('Submission', id, siteName);
}

/* ───────────────────────── 汎用詳細Embed ───────────────────────── */

export interface DetailEmbedRenderOptions {
    title: string;
    description: string;
    canonicalUrl: string;
    imageUrl: string;
    /** ブラウザ向けリダイレクト/リンク先 (atcoder.jp) */
    atcoderUrl: string;
    siteName: string;
    accentColor: string;
    /** 人間向けページの大見出し */
    heading: string;
    /** 大きく表示するテキスト (例: AC / ABC / 42.3%) */
    bigText: string;
    /** 人間向けページのテーブル行 */
    rows: Array<[string, string]>;
}

/** 詳細ページのHTMLを共通レイアウトで組み立てる */
export function buildDetailEmbedHtml(options: DetailEmbedRenderOptions): string {
    const eTitle = escapeHtml(options.title);
    const eDescription = escapeHtml(options.description);
    const eCanonical = escapeHtml(options.canonicalUrl);
    const eImage = escapeHtml(options.imageUrl);
    const eSiteName = escapeHtml(options.siteName);
    const eAtcoderUrl = escapeHtml(options.atcoderUrl);

    const rowsHtml = options.rows
        .map(([label, value]) => `      <tr><td>${escapeHtml(label)}</td><td>${escapeHtml(value)}</td></tr>`)
        .join('\n');

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${eTitle}</title>
<meta name="description" content="${eDescription}" />
<link rel="canonical" href="${eCanonical}" />
<meta property="og:title" content="${eTitle}" />
<meta property="og:description" content="${eDescription}" />
<meta property="og:type" content="article" />
<meta property="og:url" content="${eCanonical}" />
<meta property="og:site_name" content="${eSiteName}" />
<meta property="og:image" content="${eImage}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${eTitle}" />
<meta name="twitter:description" content="${eDescription}" />
<meta name="twitter:image" content="${eImage}" />
<meta name="theme-color" content="${options.accentColor}" />
<style>
  body { margin: 0; background: #000; color: #ededed; font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; }
  .card { width: min(520px, calc(100% - 48px)); border: 1px solid #2a2a2a; border-radius: 16px; background: #0a0a0a; padding: 36px; }
  .status-bar { width: 48px; height: 4px; border-radius: 2px; background: ${options.accentColor}; margin-bottom: 24px; }
  h1 { margin: 0; font-size: 28px; letter-spacing: -0.03em; }
  .status { display: inline-block; font-size: 40px; font-weight: 700; color: ${options.accentColor}; margin: 20px 0 4px; }
  table { width: 100%; margin-top: 20px; border-collapse: collapse; font-size: 14px; }
  td { padding: 8px 0; border-bottom: 1px solid #1c1c1c; }
  td:first-child { color: #707070; }
  td:last-child { text-align: right; }
  .main-link { display: inline-block; margin-top: 24px; color: #ededed; font-size: 14px; text-decoration: none; border: 1px solid #2a2a2a; border-radius: 8px; padding: 10px 16px; }
  .main-link:hover { border-color: #4d4d4d; background: #111; }
  .brand { margin-top: 28px; color: #707070; font-size: 12px; }
</style>
</head>
<body>
  <main class="card">
    <div class="status-bar"></div>
    <h1>${escapeHtml(options.heading)}</h1>
    <div class="status">${escapeHtml(options.bigText)}</div>
    <table>
${rowsHtml}
    </table>
    <a class="main-link" href="${eAtcoderUrl}">Open on atcoder.jp &rarr;</a>
    <div class="brand">${eSiteName}</div>
  </main>
</body>
</html>`;
}

/* ───────────────────────── contest ───────────────────────── */

export function buildContestEmbedTitle(contest: ContestEmbedData): string {
    return `${contest.contestId} — ${contest.title}`;
}

export function buildContestEmbedDescription(contest: ContestEmbedData): string {
    const ratedRange = contest.ratingRangeEnd >= 9999 ? `${contest.ratingRangeBegin} ~` : `${contest.ratingRangeBegin} ~ ${contest.ratingRangeEnd}`;
    const lines = [
        `${contest.title} (${contest.typeLabel})`,
        `${formatSubmissionDateTime(contest.startTime)} / Rated: ${ratedRange}`,
    ];
    const stats: string[] = [];
    if (contest.ratedUsers > 0) stats.push(`${contest.ratedUsers} rated users`);
    if (contest.submissionCount > 0) stats.push(`${contest.submissionCount} submissions`);
    if (contest.winnerName) stats.push(`Winner: ${contest.winnerName}`);
    if (stats.length > 0) lines.push(stats.join(' / '));
    return lines.join('\n');
}

export function buildContestEmbedHtml(contest: ContestEmbedData, options: { canonicalUrl: string; imageUrl: string; atcoderUrl: string; siteName: string }): string {
    const ratedRange = contest.ratingRangeEnd >= 9999 ? `${contest.ratingRangeBegin} ~` : `${contest.ratingRangeBegin} ~ ${contest.ratingRangeEnd}`;
    return buildDetailEmbedHtml({
        title: buildContestEmbedTitle(contest),
        description: buildContestEmbedDescription(contest),
        canonicalUrl: options.canonicalUrl,
        imageUrl: options.imageUrl,
        atcoderUrl: options.atcoderUrl,
        siteName: options.siteName,
        accentColor: getContestTypeColor(contest),
        heading: contest.title,
        bigText: contest.typeLabel,
        rows: [
            ['Contest', contest.contestId],
            ['Start', formatSubmissionDateTime(contest.startTime)],
            ['Duration', `${contest.duration} min`],
            ['Rated Range', ratedRange],
            ['Rated Users', contest.ratedUsers > 0 ? contest.ratedUsers.toLocaleString('en-US') : '-'],
            ['Submissions', contest.submissionCount > 0 ? contest.submissionCount.toLocaleString('en-US') : '-'],
            ['Winner', contest.winnerName || '-'],
        ],
    });
}

/* ───────────────────────── problem ───────────────────────── */

export function buildProblemEmbedTitle(problem: ProblemEmbedData): string {
    return `${problem.taskId} — ${problem.contestTitle}`;
}

export function buildProblemEmbedDescription(problem: ProblemEmbedData): string {
    const acRateText = problem.acRate !== null ? `${problem.acRate.toFixed(1)}%` : '-';
    const lines = [
        `${problem.taskId} (${problem.contestTitle})`,
        `AC Rate: ${acRateText} / ${problem.acCount.toLocaleString('en-US')} AC of ${problem.submissionCount.toLocaleString('en-US')} submissions`,
    ];
    if (problem.difficulty !== null) lines.push(`Difficulty: ${problem.difficulty}`);
    return lines.join('\n');
}

export function buildProblemEmbedHtml(problem: ProblemEmbedData, options: { canonicalUrl: string; imageUrl: string; atcoderUrl: string; siteName: string }): string {
    const acRateText = problem.acRate !== null ? `${problem.acRate.toFixed(1)}%` : '-';
    const difficultyText = problem.difficulty !== null ? problem.difficulty.toString() : '-';
    const bigText = problem.difficulty !== null ? difficultyText : acRateText;
    const accentColor = problem.difficulty !== null ? getRatingTierColorDark(problem.difficulty) : '#3d8bfd';
    return buildDetailEmbedHtml({
        title: buildProblemEmbedTitle(problem),
        description: buildProblemEmbedDescription(problem),
        canonicalUrl: options.canonicalUrl,
        imageUrl: options.imageUrl,
        atcoderUrl: options.atcoderUrl,
        siteName: options.siteName,
        accentColor,
        heading: problem.taskId,
        bigText,
        rows: [
            ['Difficulty', difficultyText],
            ['Contest', problem.contestTitle],
            ['Submissions', problem.submissionCount.toLocaleString('en-US')],
            ['AC Count', problem.acCount.toLocaleString('en-US')],
            ['AC Rate', acRateText],
            ['AC Users', problem.acUserCount.toLocaleString('en-US')],
            ['Fastest AC', problem.fastestAcTime !== null ? `${problem.fastestAcTime} ms` : '-'],
            ['Shortest AC', problem.shortestAcLength !== null ? `${problem.shortestAcLength} B` : '-'],
        ],
    });
}
