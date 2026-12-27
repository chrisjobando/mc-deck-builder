export function createGameDeletion(setPending: (pending: boolean) => void) {
  let pending = false;

  return {
    async run(remove: () => Promise<void>): Promise<boolean> {
      if (pending) return false;
      pending = true;
      setPending(true);
      try {
        await remove();
        return true;
      } finally {
        pending = false;
        setPending(false);
      }
    },
  };
}
