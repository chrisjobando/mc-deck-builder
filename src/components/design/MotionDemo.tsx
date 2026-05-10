import { motion } from 'motion/react';

export default function MotionDemo() {
  return (
    <div className="flex flex-wrap items-center gap-6">
      <motion.div
        className="grid h-28 w-28 cursor-pointer place-items-center rounded-xl border border-border/60 bg-card text-sm font-medium text-foreground shadow-md"
        transition={{ type: 'spring', stiffness: 320, damping: 18 }}
        whileHover={{ scale: 1.06, rotate: -1 }}
        whileTap={{ scale: 0.96 }}
      >
        Hover me
      </motion.div>

      <motion.div
        animate={{ y: [0, -8, 0] }}
        className="grid h-28 w-28 place-items-center rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-md"
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
      >
        Float
      </motion.div>

      <motion.div
        className="grid h-28 w-28 place-items-center rounded-xl border border-border/60 bg-secondary text-sm font-medium text-secondary-foreground shadow-md"
        initial={{ opacity: 0, y: 12 }}
        transition={{ duration: 0.45 }}
        viewport={{ once: false, margin: '-20%' }}
        whileInView={{ opacity: 1, y: 0 }}
      >
        On view
      </motion.div>
    </div>
  );
}
