export function pollLater(poll) {
  setTimeout(poll, 10);
}

export function retryLater(retry) {
  // Stryker disable next-line MuirProteusNodeTimerDelay: the delay only spaces out retries
  setTimeout(retry, 100);
}

export function fail() {
  process.exitCode = 1;
}
