// Tailors the live traffic report:
// - names the page Portal or Intro
// - writes dates as dd/mm/yyyy, and Last Updated in Vietnam time
// - shows country flags
// - shows only the useful columns of each card
// - adds a "how to read this" note to every card
//
// traffic-live.sh copies it next to the page (GoAccess --html-custom-js).
(() => {
  // Same list as PROBE in security/server.py.
  const PROBE =
    /\/\.(env|git|svn|hg|aws|ssh|vscode|htaccess|htpasswd|ds_store)|\.(php\d?|aspx?|jsp|sql|bak)(\/|$)|\/wp-|\/phpmyadmin|\/cgi-bin\/|\/actuator|\/server-status|\/api\/(env|config)$/i;
  const OPEN_KEY = 'traffic-guide-open';
  const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const NOTE_TITLE = '💡 Cách đọc';

  // Columns ticked in Panel Options at first; the rest can be ticked there.
  // COLUMNS holds the cards that need more or fewer.
  const DEFAULT_COLUMNS = ['hits', 'visitors'];
  const ALL_COLUMNS = [
    ...DEFAULT_COLUMNS,
    'bytes',
    'avgts',
    'cumts',
    'maxts',
    'method',
    'protocol',
    'country',
  ];
  const COLUMNS = {
    requests: [...DEFAULT_COLUMNS, 'bytes', 'avgts', 'method'],
    static_requests: [...DEFAULT_COLUMNS, 'avgts'],
    not_found: ['hits', 'method'],
    hosts: [...DEFAULT_COLUMNS, 'country'],
    mime_type: ['hits', 'bytes'],
  };

  const isIntro = () =>
    document.getElementById('report-title')?.textContent.startsWith('intro.');

  const rows = (panel) => window.GoAccess?.AppData?.[panel]?.data ?? [];
  const hits = (row) => Number(row.hits.count);
  const share = (list) => {
    const total = Number(window.GoAccess?.AppData?.general?.total_requests);
    const sum = list.reduce((all, row) => all + hits(row), 0);
    return total ? Math.round((sum / total) * 100) : 0;
  };
  const startsWith = (panel, text) =>
    rows(panel).filter((row) => String(row.data).startsWith(text));
  const probes = (panel) =>
    rows(panel).filter((row) => PROBE.test(String(row.data)));

  // - read:  what the card shows
  // - watch: what to look out for
  // - now:   a line from the current data, `null` if none; `alert` highlights it
  const GUIDE = {
    visitors: {
      read: 'Mỗi dòng là một ngày. Visitor = IP + browser + ngày; một người có thể bị đếm nhiều lần, và bot cũng được tính.',
      watch:
        'Hits tăng mà visitors gần như không đổi: thường là scanner, không phải khách mới.',
    },
    requests: {
      read: 'Các trang được mở nhiều nhất, không gồm file tĩnh và 404.',
      watch: () =>
        isIntro()
          ? 'Site chỉ có trang chủ và ảnh. Thấy /.env, /.git hay *.php thì xem Tx. Amount: 0 là an toàn, không lộ dữ liệu.'
          : 'Mức dùng thật ở /dashboard, /attendance, /roster… URL dò như /wp-admin chỉ xuất hiện do bị redirect, không phải mở được.',
      now: () => {
        const found = probes('requests');
        if (!found.length) return null;
        // The intro page redirects probes with an empty body.
        const served = isIntro()
          ? found.filter((row) => Number(row.bytes?.count) > 0)
          : [];
        return served.length
          ? {
              text: `${served.length} URL dò tìm trả về nội dung, kiểm tra ngay: ${served[0].data}`,
              alert: true,
            }
          : {
              text: `${found.length} dòng là URL dò tìm (/.env, *.php, /wp-…).`,
            };
      },
    },
    static_requests: {
      read: 'File JS, CSS, ảnh… Scanner thường không tải.',
      watch: () =>
        isIntro()
          ? 'Visitors của app.*.js gần số người thật hơn Unique Visitors.'
          : 'Visitors của /_next/static/… gần số người thật hơn Unique Visitors.',
    },
    not_found: {
      read: 'Các URL không tồn tại (404), phần lớn do scanner dò.',
      watch:
        'Bỏ qua /.env, /.git, *.php. Chỉ sửa khi trang hoặc ảnh thật bị 404.',
      now: () => {
        const total = rows('not_found').length;
        if (!total) return null;
        return {
          text: `${probes('not_found').length}/${total} URL trong bảng là URL dò tìm.`,
        };
      },
    },
    hosts: {
      read: 'Các IP gửi nhiều request nhất.',
      watch:
        'IP có hàng trăm hits thường là bot, nhưng có thể là bạn hoặc thành viên đội. Kiểm tra trước khi chặn.',
      now: () => {
        const top = [...rows('hosts')]
          .sort((a, b) => hits(b) - hits(a))
          .slice(0, 6);
        if (!top.length) return null;
        return {
          text: `${top.length} IP đứng đầu chiếm ${share(top)}% request.`,
        };
      },
    },
    geolocation: {
      read: 'Quốc gia của từng IP, gom theo châu lục. Bấm dòng để xem từng nước.',
      watch:
        'Khách thật chủ yếu ở Việt Nam. Nước khác nhiều hits, ít visitors thường là bot. VPN và 4G roaming có thể làm sai quốc gia.',
      now: () => {
        const vietnam = rows('geolocation')
          .flatMap((row) => row.items ?? [])
          .find((item) => String(item.data).startsWith('VN'));
        if (!vietnam) return null;
        return {
          text: `Việt Nam có ${vietnam.visitors.count} visitors, chiếm ${share([vietnam])}% request.`,
        };
      },
      source: ['IP Geolocation by DB-IP', 'https://db-ip.com'],
    },
    os: {
      read: 'Hệ điều hành khách đang dùng, gồm cả bot.',
      watch:
        'Bot có thể giả mobile hoặc desktop, nên tỉ lệ chỉ mang tính ước lượng.',
    },
    browsers: {
      read: 'Browser khách đang dùng, gồm cả bot.',
      watch:
        'Crawlers gồm Googlebot và bot xem trước link Facebook. Others/Unknown phần lớn là script. UptimeRobot đã bị loại.',
      now: () => {
        const bots = [
          ...startsWith('browsers', 'Crawlers'),
          ...startsWith('browsers', 'Others'),
          ...startsWith('browsers', 'Unknown'),
        ];
        if (!bots.length) return null;
        return {
          text: `Crawlers, Others và Unknown chiếm ${share(bots)}% request.`,
        };
      },
    },
    visit_time: {
      read: 'Request theo giờ trong ngày (VNT), cộng dồn mọi ngày trong report.',
      watch:
        'Xem visitors thay vì hits: một đợt scan có thể tạo giờ cao điểm giả.',
    },
    vhosts: {
      read: 'Domain khách truy cập.',
      watch: 'Chỉ nên có domain của site. Domain lạ thường là scanner.',
    },
    referring_sites: {
      read: 'Khách đến từ trang nào.',
      watch: () =>
        isIntro()
          ? 'Cho biết kênh thu hút khách: Instagram, Facebook hay Google. Bỏ qua intro.saigon-rovers.com: trang tự tải ảnh và file.'
          : 'Phần lớn là saigon-rovers.com, do khách chuyển trang trong site. Domain lạ thường là spam; đừng mở.',
    },
    status_codes: {
      read: '2xx: thành công. 3xx: redirect. 4xx: sai hoặc không tồn tại. 5xx: lỗi server.',
      watch: () =>
        isIntro()
          ? '4xx cao là bình thường khi bị scan. Chỉ lo nếu có 5xx.'
          : '3xx cao là bình thường khi chưa đăng nhập bị redirect. Chỉ lo nếu có 5xx.',
      now: () => {
        if (!rows('status_codes').length) return null;
        const errors = startsWith('status_codes', '5');
        const count = errors.reduce((all, row) => all + hits(row), 0);
        const client = share(startsWith('status_codes', '4'));
        return {
          text: count
            ? `Có ${count} lỗi 5xx. Xem log app để tìm request lỗi. 4xx chiếm ${client}%.`
            : `Không có 5xx. 4xx chiếm ${client}% request.`,
          alert: count > 0,
        };
      },
    },
    mime_type: {
      read: 'Loại nội dung: trang, ảnh, JS…',
      watch: 'Xem loại tốn băng thông nhất (Tx. Amount).',
    },
    tls_type: {
      read: 'Phiên bản mã hoá HTTPS.',
      watch: 'TLSv1.3 và TLSv1.2 đều ổn; thường không cần xem card này.',
    },
    utm_campaigns: {
      read: 'Chiến dịch lấy từ utm_… trong link.',
      watch: 'Luôn trống vì đã bỏ query string để không lộ token.',
    },
  };

  // Card id and what to check there, in reading order.
  const OVERVIEW = [
    ['status_codes', 'Status codes: có 5xx không?'],
    ['hosts', 'Hostnames and IPs: có IP nào gửi hàng trăm request không?'],
    ['requests', 'Requested files: có trang nào lạ không?'],
    ['referring_sites', 'Referring sites: khách đến từ đâu?'],
  ];

  const opened = () => {
    try {
      return JSON.parse(localStorage.getItem(OPEN_KEY)) ?? [];
    } catch {
      return [];
    }
  };

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  const line = (label, text) => {
    const node = element('p');
    node.append(element('strong', '', `${label}: `), text);
    return node;
  };

  // Notes start closed; an opened one stays open after a reload.
  const createNote = (id, title) => {
    const note = element('details', 'traffic-guide');
    note.dataset.guide = id;
    note.open = opened().includes(id);
    note.append(element('summary', '', title));
    note.addEventListener('toggle', () => {
      const others = opened().filter((item) => item !== id);
      localStorage.setItem(
        OPEN_KEY,
        JSON.stringify(note.open ? [...others, id] : others),
      );
    });
    return note;
  };

  const updateNow = (note, now) => {
    // Keeps a warning visible while the note is closed.
    const title = now?.alert ? `${NOTE_TITLE} ⚠️` : NOTE_TITLE;
    const summary = note.querySelector('summary');
    if (summary.textContent !== title) summary.textContent = title;

    let node = note.querySelector('.traffic-guide-now');
    if (!now) {
      node?.remove();
      return;
    }
    if (!node) {
      node = element('p', 'traffic-guide-now');
      note.append(node);
    }
    const text = `${now.alert ? '⚠️' : '📊'} Hiện tại: ${now.text}`;
    if (node.textContent !== text) node.textContent = text;
    node.classList.toggle('is-alert', Boolean(now.alert));
  };

  const render = () => {
    const panels = document.getElementById('panels');
    if (!panels?.children.length) return;

    if (!document.querySelector('[data-guide="overview"]')) {
      const note = createNote('overview', '🧭 Xem nhanh theo thứ tự');
      const list = element('ol');
      for (const [id, text] of OVERVIEW) {
        const link = element('a', '', text);
        link.href = `#panel-${id}`;
        const item = element('li');
        item.append(link);
        list.append(item);
      }
      note.append(list);
      panels.before(note);
    }

    for (const [id, guide] of Object.entries(GUIDE)) {
      const card = document.getElementById(`panel-${id}`);
      if (!card) continue;
      let note = card.querySelector('.traffic-guide');
      if (!note) {
        note = createNote(id, NOTE_TITLE);
        note.append(
          line('Cho biết', guide.read),
          line(
            'Chú ý',
            typeof guide.watch === 'function' ? guide.watch() : guide.watch,
          ),
        );
        if (guide.source) {
          const [text, href] = guide.source;
          const link = element('a', '', text);
          link.href = href;
          const credit = element('p');
          credit.append(link);
          note.append(credit);
        }
        card.firstElementChild.after(note);
      }
      updateNow(note, guide.now?.());
    }
  };

  // Read by GoAccess on window load; choices saved in the browser win.
  const setColumns = () => {
    const prefs = { perPage: 10, ...window.html_prefs };
    for (const panel of Object.keys(GUIDE)) {
      const shown = COLUMNS[panel] ?? DEFAULT_COLUMNS;
      const hidden = ALL_COLUMNS.filter((column) => !shown.includes(column));
      prefs[panel] = {
        ...prefs[panel],
        columns: Object.fromEntries(
          hidden.map((column) => [column, { hide: true }]),
        ),
      };
    }
    window.html_prefs = prefs;
  };

  const setPageName = () => {
    const name = isIntro() ? 'Intro' : 'Portal';
    document.title = `${name} · ${document.title}`;
    for (const span of document.querySelectorAll('.h-dashboard > span')) {
      for (const node of span.childNodes) {
        if (node.nodeType === Node.TEXT_NODE && node.data.trim()) {
          node.data = ` ${name}`;
        }
      }
    }
  };

  /** @example '2026-12-26 15:25:54 +0700' → '15:25:54 26/12/2026 (VN)' */
  const toVietnamTime = (text) => {
    const [, date, time, hours, minutes] =
      text.match(/^(\S+) (\S+) ([+-]\d{2})(\d{2})$/) ?? [];
    if (!date) return null;
    const formatted = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(`${date}T${time}${hours}:${minutes}`));
    return `${formatted} (VN)`;
  };

  /** @example '19/Dec/2026 – 26/Dec/2026' → '19/12/2026 – 26/12/2026' */
  const toNumericMonths = (text) =>
    text.replace(/\/([A-Z][a-z]{2})\//g, (match, name) => {
      const month = MONTHS.indexOf(name) + 1;
      return month ? `/${String(month).padStart(2, '0')}/` : match;
    });

  // Reformats a text now and each time GoAccess rewrites it.
  const keepFormatted = (container, selector, format) => {
    const update = () => {
      const node = selector ? container.querySelector(selector) : container;
      const text = node && format(node.textContent.trim());
      if (text && text !== node.textContent) node.textContent = text;
    };
    new MutationObserver(update).observe(container, { childList: true });
    update();
  };

  // Every date reads dd/mm/yyyy.
  const setDateFormat = () => {
    // Tables and charts take month names from this list.
    window.GoAccess.Util.months = MONTHS.map((_, index) =>
      String(index + 1).padStart(2, '0'),
    );
    keepFormatted(document.querySelector('.last-updated'), null, toVietnamTime);
    keepFormatted(
      document.getElementById('overall'),
      'hgroup p',
      toNumericMonths,
    );
  };

  const CONTINENTS = {
    Africa: '🌍',
    Antarctica: '🌐',
    Asia: '🌏',
    Europe: '🌍',
    'North America': '🌎',
    Oceania: '🌏',
    'South America': '🌎',
  };

  /** @example 'VN' → '🇻🇳' */
  const toFlag = (code) =>
    String.fromCodePoint(
      ...[...code].map((letter) => 0x1f1a5 + letter.charCodeAt(0)),
    );

  // Swaps the country code badge in table cells for a flag, or a globe for continents.
  const setFlags = () => {
    const util = window.GoAccess.Util;
    const fmtValue = util.fmtValue;
    const regions = new Intl.DisplayNames(['en'], {
      type: 'region',
      fallback: 'none',
    });
    util.fmtValue = function (...args) {
      const value = fmtValue.apply(this, args);
      if (typeof value !== 'string') return value;
      return value.replace(
        /^<b class='span-hl g5'>([A-Z]{2})<\/b>\s+(.+)$/,
        (match, code, name) => {
          const icon =
            CONTINENTS[name] ?? (regions.of(code) ? toFlag(code) : null);
          return icon
            ? `<span class="traffic-flag" title="${code}">${icon}</span> ${name}`
            : match;
        },
      );
    };
  };

  // - Observer: cards are recreated on layout changes.
  // - Timer: GoAccess skips redrawing off-screen cards on new data.
  const init = () => {
    setPageName();
    setDateFormat();
    setFlags();
    new MutationObserver(render).observe(document.getElementById('panels'), {
      childList: true,
    });
    setInterval(render, 1000);
    render();
  };

  setColumns();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
