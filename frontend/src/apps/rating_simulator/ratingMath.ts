export interface AlgorithmRatingEvent {
    InnerPerformance: number;
    isHeuristic: boolean;
    isRated: boolean;
    contest: {
        startTime: string;
    };
}

export function G(X: number) {
    return 2.0 ** (X / 800.0);
}

export function invG(X: number) {
    return 800.0 * Math.log2(X);
}

export function mapRating(rating: number) {
    if (rating < 400) {
        return 400 / Math.exp((400 - rating) / 400);
    }
    return rating;
}

export function mapRatingInv(rating: number) {
    if (rating < 400) {
        return 400 * (1 + Math.log(rating / 400));
    }
    return rating;
}

export function correction(count: number) {
    return ((Math.sqrt(1 - 0.81 ** count) / (1 - 0.9 ** count) - 1) / (Math.sqrt(19) - 1)) * 1200;
}

export function calculateAlgorithmRating(data: AlgorithmRatingEvent[]) {
    const dataOnlyAlgo = data
        .filter((event) => !event.isHeuristic && event.isRated)
        .sort((a, b) => b.contest.startTime.localeCompare(a.contest.startTime));
    const contestCount = dataOnlyAlgo.length;
    if (contestCount === 0) {
        return 0;
    }

    let ratingA = 0;
    const ratingB = 9 * (1 - 0.9 ** contestCount);
    for (let i = 0; i < contestCount; i++) {
        ratingA += G(dataOnlyAlgo[i].InnerPerformance) * 0.9 ** (i + 1);
    }
    return mapRating(invG(ratingA / ratingB) - correction(contestCount));
}
