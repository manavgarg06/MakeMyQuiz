export function calculatePoints({ isCorrect, timeTaken, timerSeconds }) {
  if (!isCorrect) return 0;

  const BASE_POINTS = 100;
  const SPEED_BONUS = 50;

  const timeLeft = Math.max(0, timerSeconds * 1000 - timeTaken); // ms remaining
  const speedRatio = timeLeft / (timerSeconds * 1000); // 0.0 to 1.0
  const speedBonus = Math.round(speedRatio * SPEED_BONUS);

  return BASE_POINTS + speedBonus;
}

export function computeLeaderboard(participants, hostId = null, lastQuestionId = null) {
  // Sort by score descending; tie-break by total timeTaken ascending (lower is better)
  const sorted = [...participants].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const aTime = a.answers.reduce((s, x) => s + (x.timeTaken || 999999), 0);
    const bTime = b.answers.reduce((s, x) => s + (x.timeTaken || 999999), 0);
    return aTime - bTime;
  });

  return sorted.map((p, i) => {
    // Find points earned on the last question, if provided
    let lastPoints = 0;
    if (lastQuestionId) {
      const lastAns = p.answers.find(a => a.questionId === lastQuestionId);
      if (lastAns) {
        lastPoints = lastAns.pointsEarned;
      }
    }

    return {
      rank: i + 1,
      userId: p.userId,
      name: p.name,
      score: p.score,
      correctCount: p.answers.filter(a => a.isCorrect).length,
      lastPoints,
      isHost: hostId ? hostId.toString() === p.userId.toString() : false
    };
  });
}

export function evaluateAnswers(room, questionId, correctOptionId, timerSeconds) {
  for (const participant of room.participants) {
    // Find answer if submitted
    let answer = participant.answers.find(a => a.questionId === questionId);
    
    if (!answer) {
      // Create empty/timeout answer
      answer = {
        questionId,
        selectedOptionId: null,
        isCorrect: false,
        timeTaken: timerSeconds * 1000,
        pointsEarned: 0,
        answeredAt: new Date()
      };
      participant.answers.push(answer);
    } else {
      // Evaluate submitted answer
      answer.isCorrect = answer.selectedOptionId === correctOptionId;
      answer.pointsEarned = calculatePoints({
        isCorrect: answer.isCorrect,
        timeTaken: answer.timeTaken,
        timerSeconds
      });
      participant.score += answer.pointsEarned;
    }
  }

  // Compute updated ranks
  const leaderboard = computeLeaderboard(room.participants, room.hostId, questionId);
  for (const item of leaderboard) {
    const p = room.participants.find(part => part.userId.toString() === item.userId.toString());
    if (p) {
      p.rank = item.rank;
    }
  }

  return leaderboard;
}

export default {
  calculatePoints,
  computeLeaderboard,
  evaluateAnswers
};
