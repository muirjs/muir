export function finish(errors) {
  if (errors.length === 0) {
    process.exitCode = 0;
  }

  return errors.length;
}
