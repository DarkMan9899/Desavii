/** What happened to a record, one entry below another: what, when, who. */

import PropTypes from 'prop-types';
import styles from './Timeline.module.scss';

export default function Timeline({ entries }) {
  return (
    <ol className={styles.entries}>
      {entries.map(({ id, title, time, actor, note }) => (
        <li key={id} className={styles.entry}>
          <div className={styles.title}>{title}</div>
          <div className={styles.meta}>
            <span>{time}</span>
            {actor && <span>{actor}</span>}
          </div>
          {note && <p className={styles.note}>{note}</p>}
        </li>
      ))}
    </ol>
  );
}

Timeline.propTypes = {
  entries: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      title: PropTypes.node.isRequired,
      time: PropTypes.string.isRequired,
      actor: PropTypes.node,
      note: PropTypes.node,
    }),
  ).isRequired,
};
