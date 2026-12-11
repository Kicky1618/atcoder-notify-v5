import { buildDetailCard } from './cardKit';
import { getRatingTierColor } from './utils';
import type { ProblemEmbedData } from './problemData';

/** 1200x630 の問題用OGPカードSVG */
export function buildProblemCardSVG(problem: ProblemEmbedData, options: { siteName: string }): string {
    const acRateText = problem.acRate !== null ? `${problem.acRate.toFixed(1)}%` : '-';
    const difficultyText = problem.difficulty !== null ? problem.difficulty.toString() : '-';
    const hasDifficulty = problem.difficulty !== null;
    // difficultyがあるときはそれを主表示にし、無いときは従来通りAC率を主表示にする
    let fallbackAcColor = '#111111';
    if (problem.acRate !== null) {
        if (problem.acRate >= 70) fallbackAcColor = '#008000';
        else if (problem.acRate >= 40) fallbackAcColor = '#b06000';
        else fallbackAcColor = '#c02020';
    }
    const bigLabel = hasDifficulty ? 'DIFFICULTY' : 'ACCEPTANCE';
    const bigText = hasDifficulty ? difficultyText : acRateText;
    const bigColor = hasDifficulty ? getRatingTierColor(problem.difficulty!) : fallbackAcColor;

    return buildDetailCard({
        headerTitle: problem.taskId,
        headerSubtitle: problem.contestTitle,
        bigLabel,
        bigText,
        bigColor,
        accentColor: bigColor,
        metaLines: [
            `AC: ${problem.acCount.toLocaleString('en-US')}`,
            `Submissions: ${problem.submissionCount.toLocaleString('en-US')}`,
        ],
        rows: [
            { label: 'DIFFICULTY', value: difficultyText },
            { label: 'CONTEST', value: problem.contestTitle },
            { label: 'AC COUNT', value: problem.acCount.toLocaleString('en-US') },
            { label: 'AC RATE', value: acRateText },
            { label: 'AC USERS', value: problem.acUserCount.toLocaleString('en-US') },
            { label: 'FASTEST AC', value: problem.fastestAcTime !== null ? `${problem.fastestAcTime} ms` : '-' },
            { label: 'SHORTEST AC', value: problem.shortestAcLength !== null ? `${problem.shortestAcLength} B` : '-' },
        ],
        siteName: options.siteName,
    });
}
