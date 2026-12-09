/* 예브 리뷰·체험단 도우미 — 엔진 + UI
   정적 페이지(공개). 민감정보 없이 동작하며, 입력값은 브라우저 안에서만 처리됩니다. */
(function (global) {
  'use strict';

  /* =========================================================
     1. 공통 유틸
     ========================================================= */
  function makeRng(a) {
    let s = (a >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function pick(arr, rng) {
    if (!arr || !arr.length) return '';
    return arr[Math.floor(rng() * arr.length)];
  }
  function shuffle(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function lastChar(word) {
    let s = String(word == null ? '' : word).trim();
    // 끝에 붙은 닫는 괄호·따옴표는 건너뛰고 실제로 읽히는 글자를 본다
    while (s.length > 1 && /[)\]}>」』”’"']/.test(s.charAt(s.length - 1))) s = s.slice(0, -1);
    return s.charAt(s.length - 1);
  }
  function hasJong(word) {
    const ch = lastChar(word);
    if (!ch) return false;
    const code = ch.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) return (code - 0xAC00) % 28 > 0;
    if (/[0-9]/.test(ch)) return '013678'.indexOf(ch) >= 0;   // 영·일·삼·육·칠·팔
    if (/[A-Za-z]/.test(ch)) return 'aeiou'.indexOf(ch.toLowerCase()) < 0; // 모음으로 끝나면 받침 없음
    return false;
  }
  function josa(word, withJong, withoutJong) {
    return String(word) + (hasJong(word) ? withJong : withoutJong);
  }
  function roJosa(word) {
    if (!word) return String(word || '');
    const ch = lastChar(word);
    const code = ch.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      const jong = (code - 0xAC00) % 28;
      return word + (jong === 0 || jong === 8 ? '로' : '으로');
    }
    if (/[0-9]/.test(ch)) return word + ('013678'.indexOf(ch) >= 0 ? '으로' : '로');
    if (/[A-Za-z]/.test(ch)) return word + ('aeiou'.indexOf(ch.toLowerCase()) < 0 ? '으로' : '로');
    return word + '로';
  }
  function fill(tpl, ctx) {
    if (!tpl) return '';
    return String(tpl)
      .replace(/\{M_UN\}/g, ctx.M ? josa(ctx.M, '은', '는') : '')
      .replace(/\{M_EUN\}/g, ctx.M ? josa(ctx.M, '은', '는') : '')
      .replace(/\{M_I_GA\}/g, ctx.M ? josa(ctx.M, '이', '가') : '')
      .replace(/\{M_EUL\}/g, ctx.M ? josa(ctx.M, '을', '를') : '')
      .replace(/\{M_IRANG\}/g, ctx.M ? josa(ctx.M, '이랑', '랑') : '')
      .replace(/\{M_WA\}/g, ctx.M ? josa(ctx.M, '과', '와') : '')
      .replace(/\{M_IEYO\}/g, ctx.M ? josa(ctx.M, '이에요', '예요') : '')
      .replace(/\{M_RO\}/g, ctx.M ? roJosa(ctx.M) : '')
      .replace(/\{STORE_EUN\}/g, ctx.STORE ? josa(ctx.STORE, '은', '는') : '')
      .replace(/\{STORE_EUL\}/g, ctx.STORE ? josa(ctx.STORE, '을', '를') : '')
      .replace(/\{STORE_I_GA\}/g, ctx.STORE ? josa(ctx.STORE, '이', '가') : '')
      .replace(/\{STORE\}/g, ctx.STORE || '')
      .replace(/\{SUBJ\}/g, ctx.SUBJ || '메뉴')
      .replace(/\{THIS_EUN\}/g, ctx.THIS ? josa(ctx.THIS, '은', '는') : '')
      .replace(/\{THIS\}/g, ctx.THIS || '')
      .replace(/\{W_UN\}/g, ctx.W ? josa(ctx.W, '은', '는') : '')
      .replace(/\{W_EUN\}/g, ctx.W ? josa(ctx.W, '은', '는') : '')
      .replace(/\{W_I_GA\}/g, ctx.W ? josa(ctx.W, '이', '가') : '')
      .replace(/\{W_EUL\}/g, ctx.W ? josa(ctx.W, '을', '를') : '')
      .replace(/\{W_IRANG\}/g, ctx.W ? josa(ctx.W, '이랑', '랑') : '')
      .replace(/\{W\}/g, ctx.W || '')
      .replace(/\{M\}/g, ctx.M || '');
  }

  /* =========================================================
     2. 영수증 리뷰 — 문장 풀 & 생성 엔진
     ========================================================= */

  /* ---------- 2-1. 의미 그룹 (같은 그룹 문장은 리뷰당 1개) ---------- */
  const TAG_GROUP = {
    tasty: 'taste', thick: 'texture', spicy: 'spice', fresh: 'fresh', sweet: 'dessert',
    amount: 'portion', kind: 'service', clean: 'hygiene', facility: 'hygiene',
    value: 'price', price: 'price', solo: 'solo', kids: 'family', parking: 'parking',
    photo: 'photo', cozy: 'mood', quick: 'speed', shortwait: 'speed', fast: 'speed',
    revisit: 'revisit', result: 'result', hair: 'hair', scalp: 'scalp',
    detail: 'consult', explain: 'consult', petcalm: 'pet', location: 'location', reserve: 'reserve'
  };
  /* 문장이 흘러가는 순서: 맛 → 양 → 응대/설명 → 위생 → 가격 → 결과 → 분위기 → 사진 → 혼밥/가족 → 속도 → 주차/위치/예약 */
  const GROUP_ORDER = ['taste', 'texture', 'spice', 'fresh', 'dessert', 'portion', 'consult',
    'service', 'hygiene', 'price', 'result', 'hair', 'scalp', 'pet', 'mood', 'photo', 'solo',
    'family', 'speed', 'parking', 'location', 'reserve', 'revisit'];

  /* ---------- 2-2. 태그별 문장 풀 ----------
     원칙: 매장명·메뉴명은 본문에서 쓰지 않는다(도입부에서 한 번).
     뒷문장은 '이 메뉴', '음식', '한 그릇' 같은 대명사나 생략으로 잇는다. */
  const TAGS = {
    tasty: {
      label: '맛있어요',
      p: [
        '맛은 기대 이상이었어요.',
        '간이 딱 맞아서 끝까지 맛있게 먹었네요.',
        '첫 입에 맛있다는 말이 먼저 나오더라고요.',
        '별 기대 없이 갔는데 꽤 괜찮았어요.',
        '입에 맞아서 거의 다 먹었어요.',
        '먹고 나서도 맛이 기억에 남는 편이에요.'
      ],
      b: [
        '맛은 진짜 인정이에요 ㅋㅋ',
        '한 입 먹자마자 여기 잘한다 싶었어요!',
        '맛있다고 입소문 난 데는 이유가 있네요 ㅋㅋ',
        '먹는 내내 맛있다 맛있다 했어요 ㅎㅎ',
        '이건 다시 먹으러 와야 하는 맛이에요!',
        '맛있어서 남기기가 아까웠어요 ㅋㅋ'
      ],
      i: [
        '맛은 무난하게 잘 나오는 편이에요.',
        '간이 세지 않아서 끝까지 먹기 편해요.',
        '사진보다 실제 맛이 더 괜찮았어요.',
        '맛의 밸런스가 좋아 호불호가 적을 것 같아요.',
        '양념이 과하지 않아 오래 먹어도 물리지 않아요.'
      ]
    },
    thick: {
      label: '꾸덕해요',
      p: [
        '국물이 진하고 꾸덕해서 좋았어요.',
        '국물이 묵직하게 졸아 있어서 면에 잘 붙네요.',
        '국물 농도가 높아서 마지막까지 맛이 살아 있어요.',
        '국물이 걸쭉해서 밥을 비벼 먹기 좋더라고요.'
      ],
      b: [
        '국물이 꾸덕꾸덕한 게 딱 제 취향이에요 ㅋㅋ',
        '국물이 이렇게 꾸덕할 줄은 몰랐어요!',
        '국물까지 다 마시고 싶은 정도예요 ㅋㅋ',
        '꾸덕한 국물 좋아하시면 여기 꼭 가보세요!'
      ],
      i: [
        '국물이 진해서 면발에 양념이 잘 묻어 있어요.',
        '국물 농도가 높은 편이라 밥을 따로 시키면 더 좋아요.',
        '국물이 진한 편이라 매운맛이 조금 약하게 느껴질 수 있어요.',
        '국물 양은 많지 않지만 농도는 꽤 진한 편이에요.'
      ]
    },
    spicy: {
      label: '매콤해요',
      p: [
        '매콤한 맛이 제대로 살아 있었어요.',
        '맵기는 있지만 맛있게 매운 편이에요.',
        '매운맛이 깔끔해서 계속 먹게 되더라고요.',
        '매운 걸 잘 못 먹는데도 끝까지 먹었네요.'
      ],
      b: [
        '매운데 맛있어서 멈출 수가 없어요 ㅋㅋ',
        '매콤함 폭발인데 중독성 있어요!',
        '맵찔이인데도 도전해 볼 만했어요 ㅋㅋ',
        '매운 거 좋아하시면 무조건 만족하실 거예요!'
      ],
      i: [
        '맵기는 중상 정도로, 매운 걸 좋아하면 만족할 맛이에요.',
        '매콤함이 국물에 잘 배어 있어요.',
        '매운맛이 강하지 않고 감칠맛이 같이 올라와요.',
        '맵기 조절이 가능하니 미리 말씀하시면 편해요.'
      ]
    },
    fresh: {
      label: '재료 신선해요',
      p: [
        '재료가 신선해서 좋았어요.',
        '야채가 아삭해서 씹는 맛이 있네요.',
        '재료 상태가 좋아서 맛이 살아 있었어요.',
        '건더기가 넉넉하게 들어 있어서 좋더라고요.'
      ],
      b: [
        '재료가 진짜 신선해서 놀랐어요!',
        '야채 아삭아삭한 게 보이시나요 ㅋㅋ',
        '재료 손질이 꼼꼼해서 믿고 먹었어요.',
        '재료 상태가 좋아서 맛이 확 살아요!'
      ],
      i: [
        '재료가 신선해서 국물 맛이 깔끔해요.',
        '재료를 아끼지 않고 넣은 느낌이에요.',
        '건더기 양이 넉넉해서 먹는 재미가 있어요.',
        '재료 신선도가 좋아 기본기가 탄탄한 곳이에요.'
      ]
    },
    sweet: {
      label: '음료·디저트도 맛있어요',
      p: [
        '음료도 같이 시켰는데 깔끔해서 좋았어요.',
        '디저트가 많이 달지 않아서 딱 좋더라고요.',
        '커피 맛이 진해서 식사 후에 마시기 좋아요.',
        '디저트까지 챙겨 먹을 만한 곳이에요.'
      ],
      b: [
        '디저트까지 맛있어서 완벽했어요 ㅋㅋ',
        '커피 맛 진짜 좋아요!',
        '음료도 비주얼도 맛도 합격이에요!'
      ],
      i: [
        '원두 향이 좋고 디저트 종류도 여러 가지예요.',
        '음료는 덜 달게 조절해 달라고 하면 됩니다.',
        '디저트와 음료 조합이 잘 맞아요.'
      ]
    },
    amount: {
      label: '양 많아요',
      p: [
        '양이 넉넉해서 배부르게 먹었어요.',
        '1인분인데 양이 꽤 많네요.',
        '한 그릇 양이 적지 않아서 든든했어요.',
        '성인 남자도 배부를 만한 양이에요.'
      ],
      b: [
        '양이 진짜 많아서 남길 뻔했어요 ㅋㅋ',
        '이 가격에 이 양이면 혜자예요 ㅋㅋ',
        '둘이 나눠 먹어도 될 정도로 푸짐해요!',
        '양 보고 한 번 놀랐어요 ㅋㅋ'
      ],
      i: [
        '양이 넉넉해서 점심 한 끼로 충분해요.',
        '성인 기준 1인 1메뉴면 배부른 정도예요.',
        '양이 많아서 남으면 포장해 가기 좋아요.',
        '소식이라면 1인분을 나눠 먹어도 될 만큼 푸짐해요.'
      ]
    },
    kind: {
      label: '친절해요',
      p: [
        '직원분들이 친절해서 편하게 이용했어요.',
        '물어보는 것마다 자세히 알려주시더라고요.',
        '응대가 부드러워서 기분 좋게 다녀왔어요.',
        '처음인데도 어색하지 않게 챙겨주셨네요.'
      ],
      b: [
        '사장님 너무 친절하셔서 또 가고 싶어요 ㅋㅋ',
        '친절함이 제일 기억에 남아요!',
        '모르는 거 물어봤는데 웃으면서 다 알려주셨어요 ㅎㅎ',
        '말 한마디 한마디가 다정하셔서 좋았어요!'
      ],
      i: [
        '직원분들이 친절하고 안내가 빨라요.',
        '안내를 자세히 해 주셔서 헤매지 않았어요.',
        '처음부터 끝까지 응대가 매끄러웠어요.',
        '바쁜 시간에도 하나씩 확인해 주시더라고요.'
      ]
    },
    clean: {
      label: '매장이 깔끔해요',
      p: [
        '매장이 깔끔해서 좋았어요.',
        '바닥과 집기가 깨끗해서 편했어요.',
        '가게가 잘 정돈되어 있어 보기 좋더라고요.',
        '위생 관리를 잘하는 게 느껴지는 곳이에요.'
      ],
      b: [
        '매장이 반짝반짝 깔끔해요!',
        '위생에 신경 쓰는 게 보여서 기분 좋아요 ㅋㅋ',
        '깔끔한 매장이라 사진도 잘 나와요.',
        '화장실까지 깨끗해서 놀랐어요 ㅋㅋ'
      ],
      i: [
        '매장이 깔끔하고 테이블 간격도 여유 있어요.',
        '위생 상태가 좋아 안심하고 이용할 수 있어요.',
        '홀 정리가 잘 되어 있어 쾌적해요.',
        '주방이 보이는 구조인데 정리가 잘 되어 있었어요.'
      ]
    },
    value: {
      label: '가성비 좋아요',
      p: [
        '가격 대비 만족스러웠어요.',
        '이 정도면 가격이 아깝지 않아요.',
        '비용이 크지 않아서 부담 없이 다녀왔어요.',
        '생각했던 것보다 금액이 착하네요.'
      ],
      b: [
        '가성비 최고예요 ㅋㅋ',
        '이 가격에 이 퀄리티면 반칙이에요 ㅋㅋ',
        '가격 보고 한 번 놀랐어요!',
        '지갑 걱정 없이 다녀왔어요 ㅋㅋ'
      ],
      i: [
        '가격과 구성이 무난해서 자주 올 것 같아요.',
        '부담 없는 가격대라 자주 이용하게 돼요.',
        '가격 대비 만족도가 높은 편이에요.',
        '가격이 합리적이어서 놀랐어요.'
      ]
    },
    solo: {
      label: '혼밥 좋아요',
      p: [
        '혼자 방문해도 어색하지 않았어요.',
        '1인 자리가 따로 있어서 편했어요.',
        '혼밥하기 좋은 분위기예요.',
        '혼자 와서 조용히 먹기 좋더라고요.'
      ],
      b: [
        '혼밥러에게 완전 추천이에요 ㅋㅋ',
        '혼자 가도 눈치 안 보여서 좋아요!',
        '혼자서도 든든하게 한 끼 가능해요!',
        '혼자 오는 손님이 많아서 어색할 틈이 없어요 ㅋㅋ'
      ],
      i: [
        '1인석이 있어 혼자 방문해도 편해요.',
        '점심시간에 혼자 들르기 좋은 곳이에요.',
        '혼자 이용하는 손님이 많아 눈치 보이지 않아요.'
      ]
    },
    kids: {
      label: '아이와 함께',
      p: [
        '아이와 함께 가기 좋았어요.',
        '가족이랑 오기에 어렵지 않아요.',
        '아이랑 같이 가도 어색하지 않았어요.'
      ],
      b: [
        '아이도 좋아하더라고요 ㅋㅋ',
        '애들 데리고 와도 눈치 안 보여서 좋아요 ㅋㅋ',
        '아이 데리고 가기 딱 좋은 곳이에요!'
      ],
      i: [
        '아이 의자가 있어 가족 방문에 편해요.',
        '아이를 데리고 와도 자리가 여유 있어요.',
        '가족 단위 손님이 많아 분위기가 편안해요.'
      ]
    },
    parking: {
      label: '주차 편해요',
      p: [
        '주차가 편해서 좋았어요.',
        '가게 근처에 주차할 곳이 있어서 편리했어요.',
        '주차 걱정 없이 방문했네요.'
      ],
      b: [
        '주차 편해서 차 가져가기 좋아요 ㅋㅋ',
        '주차 스트레스 없어요!',
        '주차장이 넓어서 초보 운전자도 괜찮아요.'
      ],
      i: [
        '주차 공간이 있어 차로 방문하기 편해요.',
        '주차하고 이동하는 거리가 짧아 접근성이 좋아요.',
        '방문 전에 주차 가능 여부를 확인하면 더 편해요.'
      ]
    },
    photo: {
      label: '사진 맛집',
      p: [
        '사진 찍기 좋은 자리가 있어요.',
        '비주얼이 좋아서 사진이 잘 나왔어요.',
        '조명이 밝아서 사진이 예쁘게 찍히더라고요.'
      ],
      b: [
        '사진 찍으러 와도 될 정도로 예뻐요!',
        '인스타 감성 제대로예요 ㅋㅋ',
        '비주얼이 진짜 예뻐요!'
      ],
      i: [
        '창가 자리에서 사진 찍기 좋아요.',
        '공간 구성이 단정해서 사진이 잘 나와요.',
        '조명이 밝아 촬영에 유리해요.'
      ]
    },
    cozy: {
      label: '분위기 좋아요',
      p: [
        '분위기가 차분해서 좋았어요.',
        '조용해서 대화하기 좋았어요.',
        '매장 분위기가 편안하네요.'
      ],
      b: [
        '분위기가 아늑해서 힐링했어요 ㅎㅎ',
        '음악도 좋고 분위기도 최고예요!',
        '여기 앉아 있으면 시간 가는 줄 몰라요 ㅋㅋ'
      ],
      i: [
        '좌석 간격이 넓어 대화하기 편해요.',
        '조명과 음악이 차분해 오래 머물기 좋아요.',
        '분위기가 차분해서 모임 장소로도 괜찮아요.'
      ]
    },
    quick: {
      label: '대기 짧아요',
      p: [
        '대기 없이 바로 들어갔어요.',
        '음식 나오는 속도가 빨랐어요.',
        '주문하고 얼마 안 돼서 나오더라고요.'
      ],
      b: [
        '대기 없이 바로 입장했어요 ㅋㅋ',
        '나오는 속도 실화예요?',
        '바쁜 점심에 딱이에요 ㅋㅋ'
      ],
      i: [
        '회전이 빨라 대기 시간이 짧은 편이에요.',
        '주문하고 금방 나와서 점심에 다녀오기 좋아요.',
        '대기 순서를 알려주셔서 기다리기 편했어요.'
      ]
    },
    revisit: {
      label: '재방문 의사',
      p: [
        '다음에 또 방문할 것 같아요.',
        '또 오고 싶은 곳이에요.',
        '근처 오면 다시 들를 것 같아요.'
      ],
      b: [
        '이건 무조건 재방문이에요 ㅋㅋ',
        '벌써 또 가고 싶어요.',
        '다음엔 다른 메뉴도 도전하러 올게요!'
      ],
      i: [
        '다음에 방문할 때는 다른 메뉴도 시도해 볼 생각이에요.',
        '재방문할 만큼 만족스러웠어요.',
        '주변에도 추천하고 싶은 곳이에요.'
      ]
    },
    result: {
      label: '원하는 스타일',
      p: [
        '원하는 스타일로 딱 나왔어요.',
        '상담한 대로 결과가 나왔네요.',
        '생각보다 훨씬 마음에 들어요.'
      ],
      b: [
        '원하는 스타일 그대로 나왔어요 ㅋㅋ',
        '이거 완전 성공이에요!',
        '거울 보고 한 번 더 봤어요 ㅋㅋ'
      ],
      i: [
        '원하는 이미지를 보여드리고 상담한 대로 나왔어요.',
        '손질 방법까지 알려주셔서 유지하기 편해요.',
        '얼굴형에 맞게 조정해 주셔서 만족스러워요.',
        '주변에서 어디서 했냐고 물어봤어요.'
      ]
    },
    detail: {
      label: '상담 자세해요',
      p: [
        '상담을 자세히 해 주셨어요.',
        '제가 원하는 걸 먼저 물어봐 주시더라고요.',
        '설명이 자세해서 이해하기 쉬웠어요.'
      ],
      b: [
        '상담 진짜 친절하고 자세해요!',
        '제 얘기 끝까지 들어주셔서 감동했어요 ㅎㅎ',
        '궁금한 거 다 물어봐도 다 알려주세요!'
      ],
      i: [
        '현재 상태와 관리 방법을 함께 설명해 주셨어요.',
        '비용과 소요 시간을 미리 알려주셔서 좋았어요.',
        '선택지를 비교해서 설명해 주셔서 결정하기 쉬웠어요.'
      ]
    },
    hair: {
      label: '머리결 좋아져요',
      p: [
        '머리결이 부드러워졌어요.',
        '스타일이 오래 유지되는 편이에요.',
        '손상 없이 마무리돼서 좋았어요.'
      ],
      b: [
        '머리결이 진짜 부드러워졌어요!',
        '손으로 만지면 감기는 느낌 알아요? ㅋㅋ',
        '스타일 예뻐서 계속 셀카 찍었어요.'
      ],
      i: [
        '시술 후 머리결이 차분해지고 단정해졌어요.',
        '집에서 관리하는 방법까지 안내해 주셨어요.',
        '다음 방문 주기를 함께 정해 주셔서 좋아요.'
      ]
    },
    scalp: {
      label: '두피 개운해요',
      p: [
        '두피가 시원하고 개운해요.',
        '각질이 줄어든 느낌이에요.',
        '두피가 한결 편안해지네요.'
      ],
      b: [
        '두피가 이렇게 시원할 수가 없어요 ㅋㅋ',
        '머리 맑아지는 느낌이에요!',
        '한 번 받았는데도 차이가 느껴져요!'
      ],
      i: [
        '두피 상태를 확인하며 케어해 주셨어요.',
        '각질과 유분 상태를 함께 봐 주셔서 좋았어요.',
        '홈케어 제품도 추천해 주셨어요.'
      ]
    },
    price: {
      label: '가격 합리적',
      p: [
        '가격이 합리적이에요.',
        '비용 안내가 명확했어요.',
        '예상했던 금액과 크게 다르지 않았어요.'
      ],
      b: [
        '가격 진짜 합리적이에요 ㅋㅋ',
        '이 정도면 가격 거품 없어요!',
        '부담 없는 가격이라 좋아요.'
      ],
      i: [
        '비용을 항목별로 미리 안내해 주셨어요.',
        '추가 비용 없이 진행돼서 안심했어요.',
        '가격대가 지역 평균보다 무난한 편이에요.'
      ]
    },
    reserve: {
      label: '예약 편해요',
      p: [
        '예약하고 가니 기다리지 않아서 좋았어요.',
        '예약이 간단해서 편했어요.',
        '시간 맞춰 방문했더니 바로 진행되더라고요.'
      ],
      b: [
        '예약하고 가면 기다리지 않아요 ㅋㅋ',
        '예약 시스템 편해서 좋아요!',
        '시간 딱 맞춰 가면 끝!'
      ],
      i: [
        '온라인 예약이 가능해 시간 맞춰 방문하기 좋아요.',
        '예약할 때 원하는 시간대를 고를 수 있어요.',
        '예약 알림을 보내주셔서 시간을 놓치지 않았어요.'
      ]
    },
    explain: {
      label: '설명 자세해요',
      p: [
        '증상을 자세히 설명해 주셨어요.',
        '왜 그런지 알기 쉽게 알려주시더라고요.',
        '진료 계획을 차근차근 설명해 주셨네요.'
      ],
      b: [
        '설명을 진짜 쉽게 해 주셔서 좋았어요!',
        '궁금한 거 하나하나 답해 주셨어요 ㅎㅎ',
        '어렵지 않게 설명해 주셔서 안심됐어요.'
      ],
      i: [
        '검사 결과를 화면으로 보며 설명해 주셨어요.',
        '진료 후 주의사항을 서면으로도 주셨어요.',
        '다음 진료까지 관리 방법을 안내해 주셨어요.'
      ]
    },
    shortwait: {
      label: '대기 짧아요',
      p: [
        '대기 시간이 짧아서 좋았어요.',
        '예약 시간에 바로 진료받았어요.',
        '기다림 없이 진행돼서 편하네요.'
      ],
      b: [
        '대기 거의 없이 바로 봤어요 ㅋㅋ',
        '5분도 안 기다렸어요!',
        '시간 아끼기 좋아요!'
      ],
      i: [
        '예약제로 운영되어 대기 시간이 짧아요.',
        '접수 후 안내가 빨라 오래 기다리지 않았어요.',
        '진료 시간 예약이 세분화되어 있어 편해요.'
      ]
    },
    facility: {
      label: '시설 깨끗해요',
      p: [
        '시설이 깨끗해서 좋았어요.',
        '장비가 잘 갖춰져 있어 보였어요.',
        '내부가 단정해서 안심이 됐어요.'
      ],
      b: [
        '시설이 진짜 깨끗해요!',
        '병원인데 쾌적해서 놀랐어요 ㅋㅋ',
        '장비도 최신이라 믿음이 갔어요.'
      ],
      i: [
        '진료실과 대기 공간이 분리되어 쾌적해요.',
        '최신 장비를 갖추고 있어 검사가 빠르게 진행됐어요.',
        '위생 관리를 철저히 하는 게 보였어요.'
      ]
    },
    petcalm: {
      label: '반려동물 편안해요',
      p: [
        '반려동물이 편안해했어요.',
        '낯선 곳인데도 금방 적응하더라고요.',
        '무서워하지 않게 배려해 주셨어요.'
      ],
      b: [
        '우리 아이가 여기서는 얌전했어요 ㅋㅋ',
        '무서워하지 않게 달래주셔서 감사했어요!',
        '병원 무서워하는 애인데 괜찮았어요!'
      ],
      i: [
        '진료 전에 아이 성향을 먼저 물어봐 주셨어요.',
        '보호자와 떨어지지 않게 진행해 주셨어요.',
        '진료 후 주의사항과 관리법을 알려주셨어요.'
      ]
    },
    fast: {
      label: '처리 빨라요',
      p: [
        '처리가 빨라서 좋았어요.',
        '오래 기다리지 않고 끝났어요.',
        '안내가 빠르고 정확했네요.'
      ],
      b: [
        '진짜 빨라요 ㅋㅋ',
        '생각보다 금방 끝났어요!',
        '시간 아끼기 최고예요!'
      ],
      i: [
        '예약 시간에 맞춰 바로 진행됐어요.',
        '필요한 서류와 절차를 미리 알려주셨어요.',
        '처리 결과를 문자로 안내해 주셨어요.'
      ]
    },
    location: {
      label: '위치 좋아요',
      p: [
        '위치가 찾기 쉬워요.',
        '역에서 가까워 접근성이 좋아요.',
        '지나가다 눈에 잘 띄더라고요.'
      ],
      b: [
        '역에서 바로라 찾기 쉬워요 ㅋㅋ',
        '위치 최고예요!',
        '지나다니다 발견했어요!'
      ],
      i: [
        '대중교통에서 가까워 찾아가기 편해요.',
        '주변에 볼거리가 많아 함께 둘러보기 좋아요.',
        '지도에서 보는 것보다 찾기 쉬운 위치예요.'
      ]
    }
  };
  /* ---------- 2-3. 업종별 도입부·마무리 ---------- */
  const SECTORS = {
    food: {
      label: '맛집·카페',
      defaultMenu: '주문한 메뉴',
      subj: '메뉴',
      thisWord: '이 메뉴',
      chips: ['tasty', 'amount', 'spicy', 'thick', 'fresh', 'sweet', 'kind', 'clean', 'value', 'solo', 'kids', 'parking', 'photo', 'cozy', 'quick', 'revisit'],
      openers: {
        p: [
          '{STORE}에서 {M} 먹고 왔어요.',
          '{STORE}에 다녀왔어요. {M} 주문했는데 만족스러웠네요.',
          '오늘 {STORE}에서 {M} 먹고 왔네요.',
          '{STORE} 다녀왔어요. 고민하다가 {M} 시켰는데 잘한 것 같아요.',
          '{STORE} 들렀다가 {M} 먹고 왔어요.'
        ],
        b: [
          '{STORE} 다녀왔어요! {M} 먹으러 갔는데 만족이에요 ㅋㅋ',
          '맛집 찾아서 {STORE} 갔다 왔어요! {M} 시켰는데 대박이에요 ㅋㅋ',
          '{STORE} 드디어 가봤어요 :) {M} 먹었는데 기대 이상이에요!',
          '{STORE}에서 {M} 먹고 왔어요~ 오늘 선택 잘했어요!'
        ],
        i: [
          '{STORE}에 다녀왔어요. 주문한 메뉴는 {M_IEYO}.',
          '{STORE}에서 {M} 먹고 온 후기예요.',
          '{STORE} 방문 후기 남겨요. {M} 주문했어요.',
          '{STORE}에 다녀온 솔직 후기예요.'
        ]
      },
      openersNoStore: {
        p: ['{M} 먹으러 다녀왔어요.', '오늘 {M} 먹고 왔어요.', '{M} 주문해서 먹고 왔어요.'],
        b: ['{M} 먹으러 갔다가 완전 만족했어요 ㅋㅋ', '오늘 {M} 먹었는데 대박이에요!', '{M} 드디어 먹어봤어요 :) 기대 이상!'],
        i: ['오늘 먹은 메뉴는 {M_IEYO}. 후기 남겨요.', '{M} 먹고 온 솔직 후기예요.', '{M} 후기예요. 방문해서 먹고 왔어요.']
      },
      openersNoMenu: {
        p: ['{STORE}에 다녀왔어요.', '오늘 {STORE} 다녀왔어요.', '{STORE} 방문하고 왔어요.'],
        b: ['오늘 {STORE} 다녀왔어요!', '{STORE} 드디어 가봤어요 :)', '맛집 찾아서 {STORE} 갔다 왔어요!'],
        i: ['{STORE}에 다녀왔어요. 방문 후기 남겨요.', '{STORE} 방문 후기예요.', '{STORE}에서 먹고 온 솔직 후기예요.']
      },
      closers: {
        p: ['전체적으로 만족스러운 한 끼였어요.', '다음에도 들를 것 같아요.', '가볍게 한 끼 하기 좋은 곳이에요.', '무난하게 만족하고 나온 한 끼였어요.', '점심 메뉴 고민될 때 다시 생각날 곳이에요.'],
        b: ['또 먹으러 갈게요 ㅋㅋ', '근처 오면 무조건 재방문이에요!', '고민 말고 가보세요, 후회 없어요 ㅋㅋ', '다음엔 다른 메뉴로 도전해 볼게요!'],
        i: ['가격과 맛 모두 무난해서 추천드려요.', '주변에 추천하고 싶은 곳이에요.', '방문 전에 메뉴를 미리 보면 주문이 편해요.', '처음 방문이라면 대표 메뉴부터 시켜 보세요.']
      }
    },
    beauty: {
      label: '뷰티·미용실',
      defaultMenu: '시술',
      subj: '시술',
      thisWord: '이 시술',
      chips: ['result', 'detail', 'hair', 'scalp', 'kind', 'price', 'reserve', 'clean', 'cozy', 'photo', 'value', 'revisit'],
      openers: {
        p: [
          '{STORE}에서 {M} 받고 왔어요.',
          '{STORE} 예약하고 {M} 했어요.',
          '{STORE} 다녀왔어요. {M} 받고 왔어요.',
          '오늘 {STORE}에서 {M} 받았어요.'
        ],
        b: [
          '{STORE}에서 {M} 받고 왔는데 완전 만족이에요 ㅋㅋ',
          '드디어 {STORE} 가봤어요! {M} 받고 기분 좋아요 :)',
          '{STORE} 다녀왔어요~ {M} 하고 왔는데 너무 좋아요!'
        ],
        i: [
          '{STORE}에서 {M} 받은 후기예요.',
          '{STORE} 예약 후 {M} 시술을 받고 왔어요.',
          '{STORE} 방문해서 {M} 받고 온 솔직 후기예요.'
        ]
      },
      openersNoStore: {
        p: ['{M} 받고 왔어요.', '오늘 {M} 하고 왔어요.', '{M} 시술 후기예요.'],
        b: ['오늘 {M} 받고 왔는데 완전 만족이에요 ㅋㅋ', '{M} 하고 왔어요~ 기분 좋아요!', '{M} 받았는데 생각보다 훨씬 좋아요!'],
        i: ['{M} 받고 온 후기예요.', '{M} 시술을 받고 왔어요.', '{M} 후기 남겨요.']
      },
      openersNoMenu: {
        p: ['{STORE}에 다녀왔어요.', '{STORE} 예약하고 다녀왔어요.', '{STORE} 방문하고 왔어요.'],
        b: ['{STORE} 다녀왔어요! 완전 만족이에요 ㅋㅋ', '드디어 {STORE} 가봤어요 :)', '{STORE} 다녀왔어요~ 너무 좋아요!'],
        i: ['{STORE}에 다녀온 후기예요.', '{STORE} 예약 후 다녀왔어요.', '{STORE} 방문 후기 남겨요.']
      },
      closers: {
        p: ['전체적으로 만족스러웠어요.', '다음에도 이용할 것 같아요.', '예약하고 편하게 다녀왔어요.', '주변에도 추천할 만해요.'],
        b: ['다음에 또 갈게요 ㅋㅋ', '여기 찜해뒀어요!', '고민하시는 분들께 추천해요!', '다음엔 다른 시술도 해보고 싶어요!'],
        i: ['정기적으로 이용하기 좋은 곳이에요.', '예약하고 방문하면 기다리지 않아 좋아요.', '가격과 시술 내용을 미리 확인하고 가면 좋아요.', '주변에 추천하고 싶은 곳이에요.']
      }
    },
    medical: {
      label: '병원·동물병원',
      defaultMenu: '진료',
      subj: '진료',
      thisWord: '이 진료',
      chips: ['explain', 'detail', 'kind', 'shortwait', 'facility', 'price', 'reserve', 'petcalm', 'kids', 'parking', 'revisit'],
      openers: {
        p: [
          '{STORE}에 다녀왔어요. {M} 때문에 간 곳이에요.',
          '{STORE}에서 진료받고 왔어요.',
          '{STORE} 방문해서 {M_EUL} 받았어요.'
        ],
        b: [
          '{STORE} 다녀왔어요! {M} 때문에 갔는데 편하게 잘 보고 왔어요 ㅎㅎ',
          '{STORE} 다녀왔어요~ 생각보다 편해서 좋았어요!',
          '{STORE} 방문했어요! 긴장했는데 잘 봐주셨어요 ㅎㅎ'
        ],
        i: [
          '{STORE}에 다녀왔어요. {M_EUL} 받고 온 후기예요.',
          '{STORE} 방문 후기예요. {M_EUL} 받고 왔어요.',
          '{STORE}에서 {M} 받고 온 솔직 후기예요.'
        ]
      },
      openersNoStore: {
        p: ['{M} 때문에 방문했어요.', '진료받고 왔어요.', '오늘 {M} 받고 온 후기예요.'],
        b: ['{M} 때문에 갔는데 편하게 잘 보고 왔어요 ㅎㅎ', '생각보다 편해서 좋았어요!', '긴장했는데 잘 봐주셔서 좋았어요 ㅎㅎ'],
        i: ['{M} 항목으로 진료를 받고 왔어요.', '진료받고 온 후기예요.', '방문해서 진료받고 온 후기 남겨요.']
      },
      openersNoMenu: {
        p: ['{STORE}에 다녀왔어요.', '{STORE}에서 진료받고 왔어요.', '{STORE} 방문하고 왔어요.'],
        b: ['{STORE} 다녀왔어요! 편하게 잘 보고 왔어요 ㅎㅎ', '{STORE} 다녀왔어요~ 생각보다 편했어요!', '{STORE} 방문했어요! 잘 봐주셨어요 ㅎㅎ'],
        i: ['{STORE}에 다녀온 후기예요.', '{STORE} 방문 후기 남겨요.', '{STORE}에서 진료받고 온 솔직 후기예요.']
      },
      closers: {
        p: ['편하게 다녀왔어요.', '다음에도 이용할 것 같아요.', '전반적으로 괜찮았어요.', '걱정했는데 생각보다 수월했어요.'],
        b: ['걱정했는데 편하게 다녀왔어요 ㅎㅎ', '앞으로 여기 올 것 같아요!', '추천할 만해요!', '다음 진료도 여기서 받으려고요!'],
        i: ['진료 전에 예약하면 대기 시간을 줄일 수 있어요.', '주변에 추천할 만한 곳이에요.', '정기 검진 받기 좋은 곳이에요.', '방문 전에 진료 시간과 예약 가능 여부를 확인해 보세요.']
      }
    },
    life: {
      label: '생활·기타',
      defaultMenu: '서비스',
      subj: '서비스',
      thisWord: '이 서비스',
      chips: ['fast', 'kind', 'price', 'location', 'clean', 'reserve', 'parking', 'kids', 'photo', 'value', 'revisit'],
      openers: {
        p: [
          '{STORE}에 다녀왔어요. {M} 이용한 후기예요.',
          '{STORE}에서 {M} 받고 왔어요.',
          '{STORE} 다녀왔어요. {M} 맡기고 왔어요.'
        ],
        b: [
          '{STORE} 다녀왔어요! {M} 이용하고 왔는데 편했어요 ㅋㅋ',
          '{STORE} 이용하고 왔어요~ 생각보다 좋아요!',
          '{STORE} 다녀왔어요! {M} 금방 끝났어요 ㅋㅋ'
        ],
        i: [
          '{STORE}에서 {M} 이용하고 온 후기예요.',
          '{STORE} 방문해서 {M} 이용했어요.',
          '{STORE} 이용 후기 남겨요.'
        ]
      },
      openersNoStore: {
        p: ['{M} 이용하고 왔어요.', '오늘 {M} 받고 왔어요.', '{M} 이용 후기예요.'],
        b: ['{M} 이용하고 왔는데 편했어요 ㅋㅋ', '{M} 이용해 봤어요~ 좋아요!', '오늘 {M} 맡기고 왔어요 ㅋㅋ'],
        i: ['{M} 이용하고 온 후기예요.', '{M} 이용 후기 남겨요.', '{M} 이용해 보고 쓴 후기예요.']
      },
      openersNoMenu: {
        p: ['{STORE}에 다녀왔어요.', '{STORE}에서 이용하고 왔어요.', '{STORE} 방문하고 왔어요.'],
        b: ['{STORE} 다녀왔어요! 편했어요 ㅋㅋ', '{STORE} 이용하고 왔어요~ 좋아요!', '{STORE} 다녀왔어요! 금방 끝났어요 ㅋㅋ'],
        i: ['{STORE}에 다녀온 후기예요.', '{STORE} 이용 후기 남겨요.', '{STORE} 방문 후기예요.']
      },
      closers: {
        p: ['편하게 이용하고 왔어요.', '필요할 때 다시 갈 것 같아요.', '생활에 유용한 곳이에요.', '생각보다 간단하게 끝났어요.'],
        b: ['근처면 한 번 들러보세요 ㅋㅋ', '생각보다 괜찮아요!', '다음에 또 이용할게요!', '시간 아끼기 좋아요!'],
        i: ['미리 예약하면 대기 없이 이용할 수 있어요.', '주변에 추천할 만해요.', '가격이 합리적이어서 부담 없어요.', '방문 전에 운영 시간을 확인해 두세요.']
      }
    }
  };

  const GLOBAL_OPENERS = {
    p: ['오늘 다녀왔어요.', '방문하고 왔어요.', '다녀온 후기 남겨요.'],
    b: ['오늘 다녀왔어요! 만족했어요 ㅋㅋ', '다녀왔어요~ 좋았어요!', '방문하고 왔는데 괜찮았어요!'],
    i: ['다녀온 후기 남겨요.', '방문 후기예요.', '다녀와서 쓴 솔직 후기예요.']
  };

  const FILLERS = {
    p: ['처음 가는 곳이었는데 찾기는 어렵지 않았어요.', '필요한 안내를 미리 받아서 편했어요.', '가는 길도 복잡하지 않았어요.'],
    b: ['생각보다 훨씬 괜찮았어요!', '주변에도 추천해 봤어요 :)', '기대보다 만족스러웠어요!'],
    i: ['방문 전에 영업시간을 확인하고 가면 편해요.', '처음 방문이라면 대표 {SUBJ}부터 시켜 보세요.', '주차와 예약 여부를 미리 확인해 두세요.']
  };

  /* 재방문 키워드를 골랐을 때는 마무리 문장이 겹치지 않도록 다른 풀을 씁니다. */
  const ALT_CLOSERS = {
    p: ['전반적으로 흠잡을 데 없이 편했어요.', '부담 없이 다시 찾을 것 같아요.', '고민 없이 찾아갈 만한 곳이에요.'],
    b: ['고민되면 그냥 가보세요, 후회 없어요 ㅋㅋ', '주변에도 소문내고 싶은 곳이에요!', '이번 방문은 성공이에요 ㅋㅋ'],
    i: ['처음 방문이라면 참고해 보세요.', '궁금한 점은 방문 전에 문의해 보세요.', '방문 전에 정보를 미리 보면 더 편해요.']
  };

  const REQUIRE = {
    p: ['{W_UN} 부분도 괜찮았어요.', '{W_EUN}도 챙겨서 좋았어요.', '특히 {W_I_GA} 마음에 들었어요.', '{W_EUL} 빼먹지 않고 챙겨주셨어요.'],
    b: ['{W_EUN}도 완전 좋아요!', '{W_UN} 꼭 확인해 보세요 ㅋㅋ', '{W_IRANG} 같이 챙겨서 더 만족해요!'],
    i: ['{W_EUN}도 함께 확인해 두면 좋아요.', '{W_UN} 측면에서도 무난했어요.', '{W_UN} 부분도 참고하세요.']
  };

  const LEN = {
    short: { label: '짧게 2줄', chips: 1, memo: 0, minBody: 1, minChars: 40 },
    normal: { label: '보통 4줄', chips: 3, memo: 1, minBody: 2, minChars: 90 },
    rich: { label: '정성 6줄+', chips: 6, memo: 2, minBody: 3, minChars: 160 }
  };

  const TONE_LABELS = { p: '담백·솔직', b: '밝고 재치', i: '정보·추천' };
  const TONE_ORDER = ['p', 'b', 'i'];

  /* ---------- 2-4. 메모 → 문장 변환 ---------- */
  function decomposeSyl(ch) {
    const code = ch.charCodeAt(0) - 0xAC00;
    if (code < 0 || code > 11171) return null;
    return { cho: Math.floor(code / 588), jung: Math.floor((code % 588) / 28), jong: code % 28 };
  }
  function composeSyl(cho, jung, jong) {
    return String.fromCharCode(0xAC00 + cho * 588 + jung * 28 + jong);
  }
  function conjugatePredicate(stem) {
    if (!stem) return '';
    const last = stem[stem.length - 1];
    if (last === '하') return stem.slice(0, -1) + '했어요';
    const d = decomposeSyl(last);
    if (!d) return '';
    const base = stem.slice(0, -1);
    if (d.jong === 0) {
      if (d.jung === 0) return base + composeSyl(d.cho, 0, 20) + '어요';
      if (d.jung === 8) return base + composeSyl(d.cho, 9, 20) + '어요';
      if (d.jung === 13) return base + composeSyl(d.cho, 14, 20) + '어요';
      if (d.jung === 1 || d.jung === 4 || d.jung === 5 || d.jung === 20) {
        return base + composeSyl(d.cho, d.jung, 20) + '어요';
      }
      return '';
    }
    const vowelA = d.jung === 0 || d.jung === 8;
    return stem + (vowelA ? '았어요' : '었어요');
  }
  function ensureEnd(s) {
    const t = String(s).trim();
    if (!t) return '';
    return /[.!?~]$/.test(t) ? t : t + '.';
  }
  function toSentence(part) {
    const t = String(part).replace(/\s+/g, ' ').trim().replace(/^[-–—•·*]\s*/, '');
    if (!t) return '';
    if (/(요|니다|까|죠|네)$/.test(t)) return ensureEnd(t);
    if (/(했|았|었|였)음$/.test(t)) return ensureEnd(t.slice(0, -1) + '어요');
    const lastD = decomposeSyl(t.charAt(t.length - 1));
    if (lastD && lastD.jong === 16 && t.length >= 3) {
      let stem = t.slice(0, -1) + composeSyl(lastD.cho, lastD.jung, 0);
      if (/으$/.test(stem)) stem = stem.slice(0, -1);
      const c = conjugatePredicate(stem);
      if (c) return ensureEnd(c);
    }
    if (/(다)$/.test(t) && t.length > 2) {
      const c = conjugatePredicate(t.replace(/(었|았)?다$/, ''));
      if (c) return ensureEnd(c);
    }
    return '';
  }
  const MEMO_SPLIT = /[,，、·\n\/]+/;
  function memoSentence(clause, tone) {
    const base = clause.replace(/\s*[.!?~]\s*$/, '');
    if (tone === 'b') return base + ' ㅋㅋ';
    return base + '.';
  }
  function memoClauses(memo, tone) {
    const parts = String(memo || '').split(MEMO_SPLIT).map(function (s) { return s.trim(); }).filter(Boolean);
    const clauses = [];
    const skipped = [];
    parts.forEach(function (part) {
      const s = toSentence(part);
      if (s) clauses.push(memoSentence(s, tone));
      else skipped.push(part);
    });
    return { clauses: clauses, skipped: skipped };
  }

  /* ---------- 2-5. 메모 키워드 자동 감지 ---------- */
  const MEMO_HINTS = [
    { re: /(꾸덕|걸쭉|국물이 진|국물 진)/, tag: 'thick' },
    { re: /(매콤|매움|매운|매워|매웠|맵|얼큰|칼칼)/, tag: 'spicy' },
    { re: /(양이 많|양 많|푸짐|양이 넉넉)/, tag: 'amount' },
    { re: /(친절|친철)/, tag: 'kind' },
    { re: /(깔끔|청결|위생)/, tag: 'clean' },
    { re: /주차/, tag: 'parking' },
    { re: /(가성비|가격|저렴|혜자)/, tag: 'value' },
    { re: /(재방문|또 오|또 가)/, tag: 'revisit' },
    { re: /(아이|애기|유아)/, tag: 'kids' },
    { re: /(혼밥|혼자)/, tag: 'solo' },
    { re: /(신선|야채|재료)/, tag: 'fresh' },
    { re: /(사진|인스타|비주얼)/, tag: 'photo' },
    { re: /(분위기|아늑|조용)/, tag: 'cozy' },
    { re: /(빠르|대기 없|바로 나)/, tag: 'quick' },
    { re: /(맛있|존맛|꿀맛)/, tag: 'tasty' }
  ];
  function memoGroups(clause) {
    const groups = [];
    MEMO_HINTS.forEach(function (h) {
      if (!h.re.test(clause)) return;
      const g = TAG_GROUP[h.tag];
      if (g && groups.indexOf(g) < 0) groups.push(g);
    });
    return groups;
  }
  function detectMemoTags(memo, sectorKey) {
    const sec = SECTORS[sectorKey];
    if (!sec) return [];
    const out = [];
    MEMO_HINTS.forEach(function (h) {
      if (h.re.test(memo) && sec.chips.indexOf(h.tag) >= 0 && out.indexOf(h.tag) < 0) out.push(h.tag);
    });
    return out;
  }

  function stripEmoji(text) {
    return String(text)
      .replace(/[ㅋㅎ]+/g, '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{1F000}-\u{1F2FF}\u2600-\u27BF\uFE0F\u2B00-\u2BFF]/gu, '')
      .replace(/[:;]-?[)D(P]/g, '')
      .replace(/\^\^/g, '')
      .replace(/\s+([.,!?~])/g, '$1')
      .replace(/([!?])\1+/g, '$1')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function splitWords(s) {
    return String(s || '').split(/[,，、·\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function charCount(s) {
    return Array.from(String(s || '')).length;
  }

  /* ---------- 2-6. 중복 방지 유틸 ----------
     · contentTokens : 문장에서 '내용어'만 뽑아 이미 쓴 단어가 반복되는지 본다
     · endingKey     : 문장 끝맺음 종류('~했어요' / '~편이에요' …)를 같게 쓰지 않는다 */
  const SKIP_TOKENS = /^(정말|너무|진짜|완전|그냥|조금|약간|기분|생각|느낌|부분|정도|메뉴|시술|진료|서비스|곳|때|거|수|것|편|제|저|이|그|여기|오늘|처음|다음|전체|기본|하나|한|두|매우|아주|좋|같|있|없|하|되|보|싶|주|받|드|시|키|내|맛|양|가격|사진)$/;
  function contentTokens(text) {
    const words = String(text).match(/[가-힣]{2,}/g) || [];
    const out = [];
    words.forEach(function (w) {
      let stem = w;
      for (let i = 0; i < 4; i++) {
        const next = stem.replace(/(하시고|하셔서|하시|했습니다|했어요|였어요|이었어요|었어요|았어요|해서|해요|이에요|예요|입니다|에는|에서|에게|으로|으러|었|았|로|은|는|이|가|을|를|의|에|도|만|과|와|고|서|면|게|지|한|된|다|요|러)$/, '');
        if (next === stem) break;
        stem = next;
      }
      if (stem.length >= 2 && !SKIP_TOKENS.test(stem) && out.indexOf(stem) < 0) out.push(stem);
    });
    return out;
  }
  function endingKey(s) {
    const t = String(s).replace(/[.!?~,\s]+$/, '').replace(/(ㅋㅋ|ㅎㅎ|ㅠㅠ|ㅎ|~)+$/, '').trim();
    if (/(으)?ㄹ게요$|을게요$|볼게요$|올게요$|갈게요$/.test(t)) return '할게요';
    if (/(았|었|였)어요$/.test(t)) return '했어요';
    if (/해요$/.test(t)) return '해요';
    if (/것 같아요$/.test(t)) return '것 같아요';
    if (/(네요|군요)$/.test(t)) return '네요';
    if (/더라고요$/.test(t)) return '더라고요';
    if (/(편이에요|이에요|예요)$/.test(t)) return '이에요';
    if (/좋아요$/.test(t)) return '좋아요';
    if (/(세요|보세요|주세요)$/.test(t)) return '하세요';
    if (/어요$/.test(t)) return '어요';
    return t.slice(-2);
  }

  function makeState(rng, blocks) {
    return {
      rng: rng,
      tokens: new Set(),
      endings: new Set(),
      blocked: (blocks || []).filter(Boolean),
      lastText: '',
      lastEnding: '',
      recent: [],
      endingCounts: {}
    };
  }
  function remember(sentence, state) {
    contentTokens(sentence).forEach(function (w) { state.tokens.add(w); });
    const ek = endingKey(sentence);
    state.endings.add(ek);
    state.endingCounts[ek] = (state.endingCounts[ek] || 0) + 1;
    state.recent = [ek, state.lastEnding].filter(Boolean);
    state.lastEnding = ek;
    state.lastText = sentence;
  }
  function pickSentence(pool, ctx, state) {
    if (!pool || !pool.length) return '';
    const cands = shuffle(pool, state.rng).map(function (s) { return fill(s, ctx); });
    let best = '';
    let bestScore = -1e9;
    cands.forEach(function (t) {
      if (!t || /\{[A-Z_]+\}/.test(t)) return;
      const blocked = state.blocked.some(function (b) { return b && t.indexOf(b) >= 0; });
      if (blocked) return;
      let shared = 0;
      contentTokens(t).forEach(function (w) { if (state.tokens.has(w)) shared++; });
      if (shared > 1) return;
      const ek = endingKey(t);
      let score = state.rng() * 0.4;
      score -= shared * 3;
      const used = state.endingCounts[ek] || 0;
      if (used >= 2) score -= 9;
      else if (state.lastEnding === ek) score -= 8;
      else if (state.recent && state.recent.indexOf(ek) >= 0) score -= 5;
      else if (used === 1) score -= 2;
      if (t === state.lastText) score -= 50;
      if (score > bestScore) { bestScore = score; best = t; }
    });
    return best;
  }
  /* 본문 안에서 같은 낱말이 두 문장에 걸쳐 나오면 뒤 문장을 덜어낸다 */
  function refineBody(parts, keepMin, seedText) {
    const seen = new Set();
    if (seedText) contentTokens(seedText).forEach(function (t) { seen.add(t); });
    const kept = [];
    const dropped = [];
    parts.forEach(function (s, idx) {
      const toks = contentTokens(s);
      const dup = toks.filter(function (t) { return seen.has(t); });
      if (dup.length) { dropped.push({ s: s, n: dup.length, idx: idx }); return; }
      kept.push({ s: s, idx: idx });
      toks.forEach(function (t) { seen.add(t); });
    });
    for (let k = 0; k < dropped.length && kept.length < keepMin; k++) {
      if (dropped[k].n <= 1) kept.push(dropped[k]);
    }
    kept.sort(function (a, b) { return a.idx - b.idx; });
    return kept.map(function (x) { return x.s; });
  }

  /* ---------- 2-7. 리뷰 1개 생성 ---------- */
  function buildOne(st, tone, rng) {
    const sec = SECTORS[st.sector] || SECTORS.food;
    const cfg = LEN[st.length] || LEN.normal;
    const store = String(st.store || '').trim();
    const useStore = !!store && st.includeStore !== false;
    let rawMenu = String(st.menu || '').trim();
    const hasMenu = !!rawMenu;
    // 메뉴 칸에 매장명까지 같이 적은 경우(예: '돈통마늘보쌈 점심정식') 매장명은 도입부에서만 나오게 뺀다
    if (useStore && rawMenu.indexOf(store) >= 0) {
      rawMenu = rawMenu.split(store).join(' ')
        .replace(/^[\s\-–—·,]+|[\s\-–—·,]+$/g, '')
        .replace(/\s{2,}/g, ' ').trim();
    }
    const M = rawMenu || sec.defaultMenu;
    const ctx = { M: M, STORE: store, SUBJ: sec.subj, THIS: sec.thisWord };

    // 매장명·메뉴명은 도입부에서 한 번만 → 도입부를 고른 뒤 본문에서는 쓰지 못하게 막는다
    const state = makeState(rng, []);

    const out = [];
    function push(s) {
      const t = String(s || '').trim();
      if (!t) return false;
      out.push(t);
      remember(t, state);
      return true;
    }

    let openPool;
    if (hasMenu) openPool = useStore ? (sec.openers[tone] || []) : (sec.openersNoStore[tone] || []);
    else if (useStore) openPool = (sec.openersNoMenu && sec.openersNoMenu[tone]) || GLOBAL_OPENERS[tone] || [];
    else openPool = GLOBAL_OPENERS[tone] || [];
    const opener = pickSentence(openPool, ctx, state);
    if (opener) push(opener);
    state.blocked = [useStore ? store : '', hasMenu ? rawMenu : ''].filter(Boolean);

    // 키워드 → 의미 그룹 순서대로 한 그룹에 한 문장만
    const chipList = Array.isArray(st.chips) ? st.chips : [];
    const orderedTags = [];
    chipList.forEach(function (id) {
      if (TAGS[id] && orderedTags.indexOf(id) < 0) orderedTags.push(id);
    });
    orderedTags.sort(function (a, b) {
      return GROUP_ORDER.indexOf(TAG_GROUP[a]) - GROUP_ORDER.indexOf(TAG_GROUP[b]);
    });

    const body = [];
    const usedGroups = {};
    let skippedMemo = [];
    function pushBody(s) {
      const t = String(s || '').trim();
      if (!t || body.indexOf(t) >= 0) return false;
      body.push(t);
      remember(t, state);
      return true;
    }

    // 메모(직접 쓴 말)를 먼저 문장으로 바꿔 두고, 같은 의미 그룹은 키워드 문장 대신 메모를 쓴다
    const memos = [];
    const memoGroupsUsed = {};
    if (cfg.memo > 0 && String(st.memo || '').trim()) {
      const memoRes = memoClauses(st.memo, tone);
      skippedMemo = memoRes.skipped;
      memoRes.clauses.slice(0, cfg.memo).forEach(function (c) {
        if (state.blocked.some(function (b) { return b && c.indexOf(b) >= 0; })) return;
        const groups = memoGroups(c);
        if (groups.some(function (g) { return memoGroupsUsed[g] || g === 'revisit'; })) return;
        const toks = contentTokens(c);
        let shared = 0;
        toks.forEach(function (w) { if (state.tokens.has(w)) shared++; });
        if (shared >= 1) return;
        memos.push(c);
        groups.forEach(function (g) { memoGroupsUsed[g] = true; });
        remember(c, state);
      });
    }

    for (let i = 0; i < orderedTags.length && body.length < cfg.chips; i++) {
      const id = orderedTags[i];
      const group = TAG_GROUP[id];
      if (group === 'revisit') continue; // 재방문은 마무리 문장이 맡는다
      if (usedGroups[group] || memoGroupsUsed[group]) continue;
      const tag = TAGS[id];
      const sentence = pickSentence(tag[tone] || [], ctx, state);
      if (!sentence) continue;
      usedGroups[group] = true;
      pushBody(sentence);
    }

    // 꼭 넣을 단어 (매장명·메뉴명을 다시 부르는 단어는 뺀다)
    const required = splitWords(st.require).filter(function (w) {
      if (!w) return false;
      if (useStore && store.indexOf(w) >= 0) return false;
      if (hasMenu && (rawMenu.indexOf(w) >= 0 || w.indexOf(rawMenu) >= 0)) return false;
      return true;
    });
    const reqSentences = [];
    required.forEach(function (w) {
      if (out.concat(body, memos).join(' ').indexOf(w) >= 0) return;
      const s = pickSentence(REQUIRE[tone], { W: w }, state);
      if (s) { reqSentences.push(s); remember(s, state); }
    });

    if (body.length < cfg.minBody) {
      const fillers = shuffle(FILLERS[tone] || [], rng);
      for (let i = 0; i < fillers.length && body.length < cfg.minBody; i++) {
        const s = fill(fillers[i], ctx);
        if (!s || /\{[A-Z_]+\}/.test(s)) continue;
        if (memos.indexOf(s) >= 0 || body.indexOf(s) >= 0) continue;
        body.push(s);
        remember(s, state);
      }
    }

    // 문장이 계속 '~해요'로만 끝나지 않도록, 본문 한 곳에만 자연스러운 연결어를 붙인다
    if (body.length > 1 && rng() < 0.35) {
      const idx = 1 + Math.floor(rng() * (body.length - 1));
      const conns = tone === 'b' ? ['그리고 ', '게다가 ']
        : tone === 'i' ? ['그리고 ', '참고로 ', '게다가 ']
          : ['그리고 ', '게다가 ', '무엇보다 '];
      const conn = pick(conns, rng);
      if (!/^(그리고|게다가|무엇보다|참고로|덤으로)/.test(body[idx])) body[idx] = conn + body[idx];
    }

    let closerPool = sec.closers[tone] || [];
    if (Array.isArray(st.chips) && st.chips.indexOf('revisit') >= 0) closerPool = ALT_CLOSERS[tone] || closerPool;
    // 마무리 문장은 앞 문장과 낱말이 겹치지 않는 것을 우선한다(예: '방문 전에' 두 번)
    const fresh = shuffle(closerPool, rng).map(function (s) { return fill(s, ctx); }).filter(function (t) {
      if (!t || /\{[A-Z_]+\}/.test(t)) return false;
      if (state.blocked.some(function (b) { return b && t.indexOf(b) >= 0; })) return false;
      return contentTokens(t).every(function (w) { return !state.tokens.has(w); });
    });
    const closer = fresh.length ? fresh[0] : pickSentence(closerPool, ctx, state);

    // 조립: 도입 → 본문 첫 문장 → 메모 → 나머지 본문 → 필수어 → 마무리
    const middle = [];
    if (body.length) middle.push(body[0]);
    memos.forEach(function (m) { middle.push(m); });
    body.slice(1).forEach(function (b) { middle.push(b); });
    reqSentences.forEach(function (r) { middle.push(r); });
    const refined = refineBody(middle, Math.max(1, cfg.minBody), opener);

    const assembled = [];
    if (opener) assembled.push(opener);
    refined.forEach(function (s) { assembled.push(s); });
    if (closer) assembled.push(closer);

    // 빼고 싶은 단어
    const banned = splitWords(st.avoid);
    let list = assembled.filter(function (s) {
      return !banned.some(function (b) { return s.indexOf(b) >= 0; });
    });

    let text = list.join(' ');
    if (st.noEmoji) {
      list = list.map(function (s) {
        let t = stripEmoji(s);
        if (t && !/[.!?~]$/.test(t)) t += '.';
        return t;
      });
      text = list.join(' ');
    }
    text = text.replace(/\s{2,}/g, ' ').replace(/\s+([.,!?~])/g, '$1').trim();
    return { text: text, skipped: skippedMemo };
  }

  function buildReviews(st) {
    const base = Math.floor(Math.random() * 1e9);
    const skippedAll = [];
    const res = TONE_ORDER.map(function (tone, i) {
      const r = buildOne(st, tone, makeRng(base + i * 7919 + 13));
      if (!skippedAll.length && r.skipped.length) skippedAll.push.apply(skippedAll, r.skipped);
      return { tone: tone, label: TONE_LABELS[tone], text: r.text };
    });
    return { results: res, skipped: skippedAll };
  }

  /* =========================================================
     3. 체험단 신청멘트
     ========================================================= */
  const CHANNELS = [
    { id: 'yezi', name: '예지브러리', sub: '리뷰·생활·나들이 / 클립·홈판', desc: '리뷰·생활·나들이 콘텐츠를 꾸준히 발행하고 있고, 클립과 홈판도 함께 운영하고 있어 사진과 짧은 영상 모두로 소개할 수 있습니다.', short: '리뷰·생활·나들이 글을 꾸준히 쓰고 있고, 클립이랑 홈판도 같이 운영하고 있어요!' },
    { id: 'save', name: '세이브데스크', sub: '생활·경제·꿀팁', desc: '생활·경제·꿀팁 콘텐츠를 정리해 발행하는 채널로, 방문에 필요한 정보를 알기 쉽게 정리해 전달하는 데 강점이 있습니다.', short: '생활·경제·꿀팁 위주로 정리해서 올리고 있어서, 정보 전달은 자신 있어요!' },
    { id: 'pick', name: '픽모아', sub: 'IT·차·생활', desc: 'IT·차·생활 카테고리를 다루는 채널로, 제품과 서비스의 특징을 항목별로 정리해 비교하는 글을 주로 발행합니다.', short: 'IT·차·생활 카테고리를 다루고 있어서, 특징을 항목별로 정리하는 걸 잘해요!' },
    { id: 'sport', name: '스포브리핑', sub: '스포츠·야구', desc: '스포츠·야구 콘텐츠를 다루는 채널로, 활동적인 장소와 체험을 생생하게 전달합니다.', short: '스포츠·야구 이야기를 주로 쓰고 있어서, 활동적인 체험은 생생하게 담을 수 있어요!' },
    { id: 'pet', name: '펫라이프데스크', sub: '반려동물·일상', desc: '반려동물과 함께하는 일상 콘텐츠를 다루는 채널로, 반려동물 동반 체험이나 용품을 소개하는 데 익숙합니다.', short: '반려동물이랑 함께하는 일상 글을 쓰고 있어서, 동반 체험 소개는 자신 있어요!' },
    { id: 'plant', name: '플랜트데스크', sub: '식물·원예', desc: '식물·원예 콘텐츠를 다루는 채널로, 공간과 제품을 섬세하게 담아 소개합니다.', short: '식물·원예 글을 쓰고 있어서, 공간이나 제품을 섬세하게 담는 걸 좋아해요!' },
    { id: 'custom', name: '직접 입력', sub: '', desc: '', short: '' }
  ];

  const DAYS = ['평일 오전', '평일 오후', '평일 저녁', '주말 오전', '주말 오후', '주말 저녁'];

  const PEOPLE = {
    solo: { label: '혼자', polite: '저 혼자 방문할 예정입니다', passion: '저 혼자 방문할 예정이에요!', brief: '1인' },
    duo: { label: '2인', polite: '2인으로 방문할 예정입니다', passion: '2인으로 방문할 예정이에요!', brief: '2인' },
    family: { label: '가족·아이 동반', polite: '가족과 아이 동반으로 방문할 예정입니다', passion: '가족과 아이랑 함께 방문할 예정이에요!', brief: '가족·아이 동반' }
  };

  const HI = {
    photo: { label: '고화질 사진 15장+', polite: '고화질 사진 15장 이상을 준비해 공간과 메뉴를 자세히 담겠습니다.', passion: '사진은 15장 이상 고화질로 빼곡하게 담을게요!', brief: '사진 15장+' },
    guide: { label: '꼼꼼한 가이드 준수', polite: '제공해 주신 가이드는 꼼꼼히 확인해 그대로 지키겠습니다.', passion: '가이드도 하나하나 다 확인하고 그대로 지킬게요!', brief: '가이드 준수' },
    clip: { label: '클립·숏폼 가능', polite: '필요하시면 클립·숏폼 영상도 함께 제작해 드릴 수 있습니다.', passion: '클립·숏폼도 만들 수 있어서 짧은 영상으로도 소개할 수 있어요!', brief: '클립·숏폼 제작 가능' },
    fast: { label: '48시간 내 포스팅', polite: '선정 후 48시간 이내에 포스팅을 완료하겠습니다.', passion: '선정되면 48시간 안에 바로 올릴게요!', brief: '48시간 내 포스팅' },
    revisit: { label: '재방문 의사', polite: '재방문 의사가 있어 이후에도 꾸준히 소개해 드릴 수 있습니다.', passion: '재방문해서 다른 메뉴도 소개하고 싶어요!', brief: '재방문 의사 있음' },
    detail: { label: '상세 정보 정리', polite: '메뉴·가격·위치·주차 등 방문에 필요한 정보를 항목별로 정리해 전달하겠습니다.', passion: '가격, 위치, 주차까지 꼼꼼하게 정리해서 알려드릴게요!', brief: '상세 정보 정리' },
    disclosure: { label: '협찬 표기 준수', polite: '협찬 사실은 본문에 명확히 표기하겠습니다.', passion: '협찬 표기도 당연히 본문에 확실히 넣을게요!', brief: '협찬 표기 준수' },
    both: { label: '블로그+클립 동시 발행', polite: '블로그 포스팅과 클립을 함께 발행할 수 있습니다.', passion: '블로그랑 클립 둘 다 올릴 수 있어요!', brief: '블로그+클립 동시 발행' }
  };

  function resolveChannel(st) {
    const found = CHANNELS.filter(function (c) { return c.id === st.channel; })[0];
    if (found && found.id !== 'custom') return found;
    const name = String(st.customName || '').trim() || '제 블로그';
    const desc = String(st.customDesc || '').trim();
    return {
      id: 'custom',
      name: name,
      sub: '',
      desc: desc || '꾸준히 콘텐츠를 발행하고 있는 블로그입니다.',
      short: desc || '꾸준히 글을 쓰고 있는 블로그예요!'
    };
  }

  function joinDays(days) {
    const list = (days || []).filter(Boolean);
    return list.join(', ');
  }
  function ensureSentence(s) {
    const t = String(s || '').trim();
    if (!t) return '';
    return /[.!?~]$/.test(t) ? t : t + '.';
  }

  function buildApply(st) {
    const ch = resolveChannel(st);
    const days = joinDays(st.days);
    const people = PEOPLE[st.people] || PEOPLE.solo;
    const store = String(st.store || '').trim();
    const region = String(st.region || '').trim();
    const provide = String(st.provide || '').trim();
    const deadline = String(st.deadline || '').trim();
    const extra = ensureSentence(st.extra);
    const highlights = (st.highlights || []).filter(function (h) { return !!HI[h]; });

    const storeRef = store ? (region ? store + ' (' + region + ')' : store) : '이번 업체';
    const channelJosa = josa(ch.name, '을', '를');

    /* 정중·신뢰형 */
    const polite = [];
    polite.push('안녕하세요, ' + channelJosa + ' 운영하는 블로거입니다.');
    polite.push(storeRef + ' 체험단 모집 공고를 보고 신청드립니다.');
    polite.push('');
    polite.push(ch.desc);
    polite.push('');
    polite.push(days
      ? '방문은 ' + days + '에 가능하고, ' + people.polite + '.'
      : '방문 일정은 협의 가능하며, ' + people.polite + '.');
    if (provide) polite.push('공고에 적힌 제공 내역(' + provide + ')도 확인했습니다.');
    highlights.forEach(function (h) { polite.push(HI[h].polite); });
    if (extra) polite.push(extra);
    if (deadline) polite.push('공고에 안내된 마감일(' + deadline + ')도 확인했습니다.');
    polite.push('');
    polite.push(highlights.indexOf('guide') >= 0
      ? '선정해 주신다면 정성껏 후기를 작성하겠습니다.'
      : '선정해 주신다면 제공해 주신 가이드를 지키며, 협찬 표기를 포함해 성실히 작성하겠습니다.');
    polite.push('감사합니다.');

    /* 열정·어필형 */
    const passion = [];
    passion.push('안녕하세요! ' + ch.name + ' 운영자입니다 :)');
    passion.push(storeRef + ' 공고 보고 정말 가보고 싶어서 신청 남겨요!');
    passion.push('');
    passion.push(ch.short);
    passion.push(days
      ? '방문 가능한 시간은 ' + days + '이고, ' + people.passion
      : '방문 일정은 협의 가능하고, ' + people.passion);
    highlights.forEach(function (h) { passion.push(HI[h].passion); });
    if (extra) passion.push(extra);
    passion.push('');
    passion.push('선정되면 사진도 글도 정성껏 준비해서 좋은 후기 남길게요. 감사합니다!');

    /* 간결·핵심형 */
    const brief = [];
    brief.push(storeRef + ' 체험단 신청합니다.');
    brief.push('· 채널: ' + ch.name + (ch.sub ? ' (' + ch.sub + ')' : ''));
    brief.push('· 방문 가능: ' + (days || '협의 가능'));
    brief.push('· 인원: ' + people.brief);
    if (highlights.length) brief.push('· 강점: ' + highlights.map(function (h) { return HI[h].brief; }).join(' / '));
    if (extra) brief.push('· 한 줄 어필: ' + extra);
    if (deadline) brief.push('· 마감일: ' + deadline);

    /* 같은 내용이 두 줄로 겹치면 뒤 줄을 덜어낸다 */
    function dedupeLines(lines) {
      const seen = [];
      return lines.filter(function (l) {
        if (!l) return true;
        const key = l.replace(/\s+/g, ' ').replace(/[.!~]$/, '').trim().slice(0, 16);
        if (seen.indexOf(key) >= 0) return false;
        seen.push(key);
        return true;
      });
    }

    return [
      { key: 'polite', label: '정중·신뢰형', text: dedupeLines(polite).join('\n') },
      { key: 'passion', label: '열정·어필형', text: dedupeLines(passion).join('\n') },
      { key: 'brief', label: '간결·핵심형', text: dedupeLines(brief).join('\n') }
    ];
  }

  /* =========================================================
     4. 공고 자동 파싱
     ========================================================= */
  const LABELS = {
    store: ['매장명', '매장 이름', '업체명', '업체 이름', '상호명', '상호', '가게명', '브랜드명', '체험처', '매장'],
    region: ['지역', '주소', '매장주소', '매장 주소', '위치', '장소'],
    provide: ['제공내역', '제공 내역', '제공내용', '제공 내용', '제공품목', '제공 품목', '제공 서비스', '제공서비스', '제공', '혜택', '체험내역', '체험 내역', '체험내용', '체험 내용', '체험품목', '서비스내역', '서비스 내역'],
    deadline: ['신청마감일', '신청 마감일', '모집마감일', '모집 마감일', '모집마감', '마감일', '마감', '신청마감', '신청 마감']
  };

  function cleanValue(v) {
    return String(v || '')
      .replace(/\s*[|│]\s*.*$/, '')
      .replace(/^[\s:：\-–—]+/, '')
      .replace(/[\s,;]+$/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function fieldByLabel(lines, labels) {
    for (let i = 0; i < lines.length; i++) {
      for (let j = 0; j < labels.length; j++) {
        const re = new RegExp('^\\s*[\\[\\](){}<>·•*\\-–—]?\\s*' + labels[j] + '\\s*[:：]\\s*(.+)$');
        const m = lines[i].match(re);
        if (m) {
          const v = cleanValue(m[1]);
          if (v) return v;
        }
      }
    }
    for (let i = 0; i < lines.length; i++) {
      for (let j = 0; j < labels.length; j++) {
        const idx = lines[i].indexOf(labels[j]);
        if (idx < 0) continue;
        const after = lines[i].slice(idx + labels[j].length);
        const m = after.match(/^\s*[:：]\s*(.+)$/);
        if (m) {
          const v = cleanValue(m[1]);
          if (v) return v;
        }
      }
    }
    return '';
  }

  const STORE_SUFFIX = /(맛집|카페|커피|식당|분식|국밥|베이커리|빵집|미용실|헤어샵|헤어|네일|피부과|의원|병원|한의원|약국|동물병원|스튜디오|공방|마트|편의점|호텔|펜션|리조트|농장|정원|식물원|학원|필라테스|요가원|사우나|찜질방|체험장|키즈카페)/;

  const STORE_STOP = /^(있다|있는|하는|이번|우리|해당|근처|주변|오늘|함께|바로|정말|많은|여러|모집|체험단|신청|공고|안내|이벤트|블로그|선정|발표|가이드|지역|제공|혜택|마감|기간|방문|리뷰|카페|매장|업체|맛집|식당|병원)$/;
  const NAME_SUFFIX = '동물병원|한의원|피부과|의원|병원|약국|미용실|헤어샵|네일|스튜디오|공방|키즈카페|필라테스|요가원|베이커리|카페|커피|펜션|호텔|리조트|농장|정원|학원';
  const CATEGORY_SUFFIX = '맛집|식당|분식|국밥|빵집|사우나|찜질방|체험장|식물원';

  function guessStore(text, lines) {
    const flat = text.replace(/\[[^\]]*\]/g, ' ');

    // 1) '○○ 동물병원'처럼 업종 단어가 상호의 일부인 경우
    const reName = new RegExp('([가-힣A-Za-z0-9&]{2,12})\\s*(?:' + NAME_SUFFIX + ')', 'g');
    let mName;
    while ((mName = reName.exec(flat))) {
      const cand = cleanValue(mName[0]);
      if (cand.length >= 3 && !STORE_STOP.test(cand.split(' ')[0])) return cand;
    }

    // 2) '○○ 맛집'처럼 업종 단어가 뒤에 붙는 경우
    const reCat = new RegExp('([가-힣A-Za-z0-9&]{2,12})\\s*(?:' + CATEGORY_SUFFIX + ')', 'g');
    let mCat;
    while ((mCat = reCat.exec(flat))) {
      const cand = cleanValue(mCat[1]);
      if (cand.length >= 2 && !STORE_STOP.test(cand)) return cand;
    }

    // 3) 줄 끝이 업종 단어
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i].replace(/\[[^\]]*\]/g, '').trim();
      if (STORE_SUFFIX.test(ln) && ln.length <= 26) {
        const cand = cleanValue(ln.replace(/^[^\w가-힣]+/, ''));
        if (cand && !STORE_STOP.test(cand)) return cand;
      }
    }

    // 4) 앞쪽 첫 줄
    for (let i = 0; i < Math.min(lines.length, 5); i++) {
      const cand = cleanValue(lines[i].replace(/^[\[\(【<♡★☆•·\-–—\s]+|[\]\)】>♡★☆\s]+$/g, ''));
      if (cand.length >= 2 && cand.length <= 26 && !STORE_STOP.test(cand) && !/[!?]$/.test(cand) && !/(체험단|모집|공고|신청|안내|이벤트|블로그|선정|발표|가이드|안녕하세요|반갑습니다)/.test(cand)) return cand;
    }
    return '';
  }

  function guessRegion(text) {
    const m1 = text.match(/(서울|경기|인천|부산|대구|광주|대전|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주)[^\n,|·\/]{0,18}/);
    if (m1) return cleanValue(m1[0]);
    const m2 = text.match(/([가-힣]{2,6}시\s?[가-힣]{1,6}(?:구|군))/);
    if (m2) return cleanValue(m2[1]);
    const m3 = text.match(/([가-힣]{2,6}(?:구|동|읍|면))/);
    if (m3) return cleanValue(m3[1]);
    return '';
  }

  function guessDeadline(text) {
    const near = text.match(/마감[^\n]{0,30}?(\d{2,4}\s?[.\-\/년]\s?\d{1,2}\s?[.\-\/월]?\s?\d{0,2}\s?일?)/);
    if (near) return normalizeDate(near[1]);
    const near2 = text.match(/마감[^\n]{0,20}?(\d{1,2}\s?월\s?\d{1,2}\s?일)/);
    if (near2) return normalizeDate(near2[1]);
    return '';
  }

  function normalizeDate(s) {
    const t = String(s || '').trim();
    const nums = t.match(/\d+/g) || [];
    const year = String(new Date().getFullYear());
    let y = '', mo = '', d = '';
    if (nums.length >= 3) {
      y = nums[0].length === 2 ? '20' + nums[0] : nums[0];
      mo = nums[1]; d = nums[2];
    } else if (nums.length === 2) {
      if (nums[0].length === 4) { y = nums[0]; mo = nums[1]; }
      else { y = year; mo = nums[0]; d = nums[1]; }
    } else if (nums.length === 1) {
      y = year; mo = nums[0];
    } else {
      return t;
    }
    const moN = parseInt(mo, 10);
    if (!moN || moN > 12) return t;
    const dN = d ? parseInt(d, 10) : 0;
    return y + '.' + String(moN).padStart(2, '0') + (dN ? '.' + String(dN).padStart(2, '0') : '');
  }

  function parseNotice(raw) {
    const text = String(raw || '').replace(/\r/g, '');
    const lines = text.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    const res = { store: '', region: '', provide: '', deadline: '', found: [] };

    const storeL = fieldByLabel(lines, LABELS.store);
    res.store = storeL || guessStore(text, lines);

    const regionL = fieldByLabel(lines, LABELS.region);
    res.region = regionL || guessRegion(text);

    const provideL = fieldByLabel(lines, LABELS.provide);
    res.provide = provideL;

    const deadlineL = fieldByLabel(lines, LABELS.deadline);
    res.deadline = deadlineL ? normalizeDate(deadlineL) : guessDeadline(text);

    if (res.store) res.found.push('매장명');
    if (res.region) res.found.push('지역');
    if (res.provide) res.found.push('제공내역');
    if (res.deadline) res.found.push('마감일');
    return res;
  }

  /* =========================================================
     5. UI
     ========================================================= */
  function init() {
    const $ = function (sel, root) { return (root || document).querySelector(sel); };
    const $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
    const esc = function (s) {
      return String(s || '').replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    };

    const rvState = {
      sector: 'food', menu: '', store: '', chips: [], memo: '', length: 'normal',
      includeStore: true, noEmoji: false, require: '', avoid: ''
    };
    const apState = {
      notice: '', store: '', region: '', provide: '', deadline: '',
      channel: 'yezi', customName: '', customDesc: '',
      days: [], people: 'solo', highlights: [], extra: ''
    };
    let rvResults = [];
    let apResults = [];

    /* ---- 토스트 ---- */
    let toastTimer = null;
    function toast(msg) {
      let el = $('#toast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'toast';
        el.className = 'toast';
        document.body.appendChild(el);
      }
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2300);
    }

    /* ---- 복사 ---- */
    function copyText(text) {
      const t = String(text || '');
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(t).then(function () {
          toast('복사됐어요! 붙여넣기 하세요 📋');
        }).catch(function () { fallbackCopy(t); });
      } else {
        fallbackCopy(t);
      }
    }
    function fallbackCopy(t) {
      try {
        const ta = document.createElement('textarea');
        ta.value = t;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, t.length);
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        toast(ok ? '복사됐어요! 붙여넣기 하세요 📋' : '복사가 안 됐어요. 길게 눌러 복사해 주세요.');
      } catch (e) {
        toast('복사가 안 됐어요. 길게 눌러 복사해 주세요.');
      }
    }

    /* ---- 탭 ---- */
    function setTab(name) {
      $$('.tab').forEach(function (b) {
        b.classList.toggle('active', b.dataset.tab === name);
        b.setAttribute('aria-selected', b.dataset.tab === name ? 'true' : 'false');
      });
      $('#panel-review').hidden = name !== 'review';
      $('#panel-apply').hidden = name !== 'apply';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    $$('.tab').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.dataset.tab); });
    });

    /* ================= 영수증 리뷰 ================= */
    function renderSectorChips() {
      const sec = SECTORS[rvState.sector];
      const wrap = $('#rv-chips');
      rvState.chips = rvState.chips.filter(function (id) { return sec.chips.indexOf(id) >= 0; });
      wrap.innerHTML = sec.chips.map(function (id) {
        const on = rvState.chips.indexOf(id) >= 0;
        return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-tag="' + id + '" aria-pressed="' + on + '">' + esc(TAGS[id].label) + '</button>';
      }).join('');
    }

    $$('#rv-sector .seg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        rvState.sector = b.dataset.sector;
        $$('#rv-sector .seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        renderSectorChips();
        const ph = { food: '예) 고추짬뽕, 아메리카노', beauty: '예) 두피케어, 레이어드컷', medical: '예) 피부 진료, 예방접종', life: '예) 세탁, 자전거 수리' }[rvState.sector];
        $('#rv-menu').placeholder = ph;
      });
    });

    $$('#rv-length .seg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        rvState.length = b.dataset.len;
        $$('#rv-length .seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
      });
    });

    $('#rv-chips').addEventListener('click', function (e) {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      const id = btn.dataset.tag;
      const i = rvState.chips.indexOf(id);
      if (i >= 0) rvState.chips.splice(i, 1); else rvState.chips.push(id);
      btn.classList.toggle('on', rvState.chips.indexOf(id) >= 0);
      btn.setAttribute('aria-pressed', rvState.chips.indexOf(id) >= 0 ? 'true' : 'false');
    });

    function collectReviewState() {
      rvState.menu = $('#rv-menu').value;
      rvState.store = $('#rv-store').value;
      rvState.memo = $('#rv-memo').value;
      rvState.require = $('#rv-require').value;
      rvState.avoid = $('#rv-avoid').value;
      rvState.includeStore = $('#rv-include-store').checked;
      rvState.noEmoji = !$('#rv-emoji').checked;
      return {
        sector: rvState.sector, menu: rvState.menu, store: rvState.store,
        chips: rvState.chips.slice(), memo: rvState.memo, length: rvState.length,
        includeStore: rvState.includeStore, noEmoji: rvState.noEmoji,
        require: rvState.require, avoid: rvState.avoid
      };
    }

    function renderReviewResults() {
      const wrap = $('#rv-results');
      wrap.hidden = false;
      wrap.innerHTML = '<div class="results-head"><span>3가지 톤으로 만들었어요</span></div>' +
        rvResults.map(function (r, i) {
          return '<article class="result-card tone-' + r.tone + '">' +
            '<div class="result-head"><span class="badge badge-' + r.tone + '">' + esc(r.label) + '</span>' +
            '<span class="count">' + charCount(r.text) + '자</span></div>' +
            '<p class="result-text" id="rv-text-' + i + '">' + esc(r.text) + '</p>' +
            '<div class="result-actions">' +
            '<button type="button" class="btn btn-copy" data-copy-review="' + i + '">📋 복사</button>' +
            '<button type="button" class="btn btn-reroll" data-reroll="' + i + '">🔄 다시 돌리기</button>' +
            '</div></article>';
        }).join('') +
        '<button type="button" class="btn btn-ghost" id="rv-all">🔄 3개 모두 다시</button>';
      wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function generateReviews() {
      const st = collectReviewState();
      const detected = detectMemoTags(st.memo, st.sector).filter(function (id) {
        return st.chips.indexOf(id) < 0;
      });
      if (detected.length) {
        detected.forEach(function (id) { st.chips.push(id); });
        rvState.chips = st.chips.slice();
        renderSectorChips();
        toast('메모에서 키워드 ' + detected.length + '개를 자동으로 골랐어요');
      }
      const built = buildReviews(st);
      rvResults = built.results;
      renderReviewResults();
      if (built.skipped.length) {
        setTimeout(function () {
          toast('메모 중 "' + built.skipped[0] + '"는 문장으로 옮기기 어려워 키워드로만 반영했어요');
        }, 1400);
      }
      if (!st.chips.length) {
        setTimeout(function () { toast('키워드를 고르면 리뷰가 더 구체적으로 나와요'); }, 2400);
      }
    }

    $('#rv-generate').addEventListener('click', generateReviews);

    $('#rv-results').addEventListener('click', function (e) {
      const copyBtn = e.target.closest('[data-copy-review]');
      if (copyBtn) {
        copyText(rvResults[Number(copyBtn.dataset.copyReview)].text);
        return;
      }
      const reBtn = e.target.closest('[data-reroll]');
      if (reBtn) {
        const i = Number(reBtn.dataset.reroll);
        const st = collectReviewState();
        const tone = rvResults[i].tone;
        const built = buildOne(st, tone, makeRng(Math.floor(Math.random() * 1e9)));
        rvResults[i] = { tone: tone, label: TONE_LABELS[tone], text: built.text };
        const card = reBtn.closest('.result-card');
        card.querySelector('.result-text').textContent = built.text;
        card.querySelector('.count').textContent = charCount(built.text) + '자';
        toast('이 리뷰만 새로 만들었어요');
        return;
      }
      if (e.target.closest('#rv-all')) generateReviews();
    });

    $('#rv-sample').addEventListener('click', function () {
      rvState.sector = 'food';
      $$('#rv-sector .seg-btn').forEach(function (x) { x.classList.toggle('active', x.dataset.sector === 'food'); });
      renderSectorChips();
      $('#rv-menu').value = '고추짬뽕';
      $('#rv-store').value = '호룡각';
      $('#rv-memo').value = '국물 엄청 꾸덕하고 매움, 사이다 빼고';
      rvState.chips = ['spicy', 'thick', 'value', 'revisit'];
      renderSectorChips();
      rvState.length = 'normal';
      $$('#rv-length .seg-btn').forEach(function (x) { x.classList.toggle('active', x.dataset.len === 'normal'); });
      toast('예시를 채웠어요. 리뷰 만들기를 눌러보세요!');
    });

    /* ================= 체험단 ================= */
    const chSel = $('#ap-channel');
    chSel.innerHTML = CHANNELS.map(function (c) {
      return '<option value="' + c.id + '">' + esc(c.id === 'custom' ? '직접 입력' : c.name + ' (' + c.sub + ')') + '</option>';
    }).join('');
    chSel.value = 'yezi';

    chSel.addEventListener('change', function () {
      apState.channel = chSel.value;
      $('#ap-custom-wrap').hidden = chSel.value !== 'custom';
    });

    $('#ap-days').innerHTML = DAYS.map(function (d) {
      return '<button type="button" class="chip" data-day="' + esc(d) + '" aria-pressed="false">' + esc(d) + '</button>';
    }).join('');

    $('#ap-days').addEventListener('click', function (e) {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      const d = btn.dataset.day;
      const i = apState.days.indexOf(d);
      if (i >= 0) apState.days.splice(i, 1); else apState.days.push(d);
      btn.classList.toggle('on', apState.days.indexOf(d) >= 0);
      btn.setAttribute('aria-pressed', apState.days.indexOf(d) >= 0 ? 'true' : 'false');
    });

    $$('#ap-people .seg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        apState.people = b.dataset.people;
        $$('#ap-people .seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
      });
    });

    $('#ap-highlights').innerHTML = Object.keys(HI).map(function (k) {
      return '<button type="button" class="chip" data-hi="' + k + '" aria-pressed="false">' + esc(HI[k].label) + '</button>';
    }).join('');

    $('#ap-highlights').addEventListener('click', function (e) {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      const k = btn.dataset.hi;
      const i = apState.highlights.indexOf(k);
      if (i >= 0) apState.highlights.splice(i, 1); else apState.highlights.push(k);
      btn.classList.toggle('on', apState.highlights.indexOf(k) >= 0);
      btn.setAttribute('aria-pressed', apState.highlights.indexOf(k) >= 0 ? 'true' : 'false');
    });

    $('#ap-parse').addEventListener('click', function () {
      const raw = $('#ap-notice').value;
      if (!raw.trim()) {
        toast('공고 내용을 먼저 붙여넣어 주세요');
        return;
      }
      const r = parseNotice(raw);
      if (r.store) $('#ap-store').value = r.store;
      if (r.region) $('#ap-region').value = r.region;
      if (r.provide) $('#ap-provide').value = r.provide;
      if (r.deadline) $('#ap-deadline').value = r.deadline;
      const note = $('#ap-parse-note');
      if (r.found.length) {
        note.textContent = '✓ ' + r.found.join(' · ') + ' 자동으로 채웠어요. 내용이 다르면 직접 수정해 주세요.';
        note.className = 'parse-note ok';
        toast(r.found.length + '개 항목을 채웠어요');
      } else {
        note.textContent = '공고에서 항목을 찾지 못했어요. 아래 칸에 직접 입력해 주세요.';
        note.className = 'parse-note warn';
        toast('자동으로 찾은 항목이 없어요');
      }
    });

    function collectApplyState() {
      return {
        notice: $('#ap-notice').value,
        store: $('#ap-store').value,
        region: $('#ap-region').value,
        provide: $('#ap-provide').value,
        deadline: $('#ap-deadline').value,
        channel: $('#ap-channel').value,
        customName: $('#ap-custom-name').value,
        customDesc: $('#ap-custom-desc').value,
        days: apState.days.slice(),
        people: apState.people,
        highlights: apState.highlights.slice(),
        extra: $('#ap-extra').value
      };
    }

    function renderApplyResults() {
      const wrap = $('#ap-results');
      wrap.hidden = false;
      wrap.innerHTML = '<div class="results-head"><span>3가지 버전으로 만들었어요</span></div>' +
        apResults.map(function (r, i) {
          return '<article class="result-card tone-' + r.key + '">' +
            '<div class="result-head"><span class="badge badge-' + r.key + '">' + esc(r.label) + '</span>' +
            '<span class="count">' + charCount(r.text) + '자</span></div>' +
            '<pre class="result-text pre" id="ap-text-' + i + '">' + esc(r.text) + '</pre>' +
            '<div class="result-actions">' +
            '<button type="button" class="btn btn-copy" data-copy-apply="' + i + '">📋 복사</button>' +
            '</div></article>';
        }).join('');
      wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    const HIST_KEY = 'yeb-helper:apply:v1';
    function loadHistory() {
      try {
        const raw = localStorage.getItem(HIST_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (e) { return []; }
    }
    function saveHistory(arr) {
      try { localStorage.setItem(HIST_KEY, JSON.stringify(arr.slice(0, 15))); } catch (e) {}
    }
    function renderHistory() {
      const list = loadHistory();
      const wrap = $('#ap-history');
      if (!list.length) {
        wrap.innerHTML = '<p class="empty">아직 생성 기록이 없어요.</p>';
        return;
      }
      wrap.innerHTML = list.map(function (h) {
        const d = new Date(h.t);
        const time = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
        const preview = (h.versions && h.versions[0] ? h.versions[0].text : '').replace(/\n/g, ' ').slice(0, 60);
        return '<div class="hist">' +
          '<div class="hist-top"><strong>' + esc(h.store || '업체 미지정') + '</strong><span>' + esc(h.channel) + ' · ' + time + '</span></div>' +
          '<p class="hist-preview">' + esc(preview) + '…</p>' +
          '<div class="hist-actions">' +
          '<button type="button" class="mini" data-hist-restore="' + h.id + '">불러오기</button>' +
          '<button type="button" class="mini" data-hist-copy="' + h.id + '">복사</button>' +
          '<button type="button" class="mini del" data-hist-del="' + h.id + '">삭제</button>' +
          '</div></div>';
      }).join('');
    }

    $('#ap-generate').addEventListener('click', function () {
      const st = collectApplyState();
      if (!st.store && !st.notice.trim()) {
        toast('매장명을 입력하거나 공고를 붙여넣어 주세요');
        return;
      }
      apResults = buildApply(st);
      renderApplyResults();
      const ch = resolveChannel(st);
      const list = loadHistory();
      list.unshift({
        id: 'h' + Date.now() + Math.floor(Math.random() * 1000),
        t: new Date().toISOString(),
        store: st.store,
        channel: ch.name,
        versions: apResults
      });
      saveHistory(list);
      renderHistory();
    });

    $('#ap-results').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-copy-apply]');
      if (!btn) return;
      copyText(apResults[Number(btn.dataset.copyApply)].text);
    });

    $('#ap-history').addEventListener('click', function (e) {
      const list = loadHistory();
      const restore = e.target.closest('[data-hist-restore]');
      if (restore) {
        const item = list.filter(function (h) { return h.id === restore.dataset.histRestore; })[0];
        if (item) {
          apResults = item.versions || [];
          renderApplyResults();
          toast('기록을 불러왔어요');
        }
        return;
      }
      const cp = e.target.closest('[data-hist-copy]');
      if (cp) {
        const item = list.filter(function (h) { return h.id === cp.dataset.histCopy; })[0];
        if (item && item.versions && item.versions[0]) copyText(item.versions[0].text);
        return;
      }
      const del = e.target.closest('[data-hist-del]');
      if (del) {
        const next = list.filter(function (h) { return h.id !== del.dataset.histDel; });
        saveHistory(next);
        renderHistory();
        toast('기록을 지웠어요');
      }
    });

    $('#ap-history-clear').addEventListener('click', function () {
      if (!loadHistory().length) { toast('지울 기록이 없어요'); return; }
      if (window.confirm('생성 기록을 모두 지울까요?')) {
        saveHistory([]);
        renderHistory();
        toast('기록을 모두 지웠어요');
      }
    });

    /* 샘플 공고 */
    const SAMPLE_NOTICE = [
      '[체험단 모집] 산본 호룡각 맛집 체험단',
      '- 지역: 경기 군포시 산본동',
      '- 제공내역: 고추짬뽕 2인분 + 사이다 2캔',
      '- 모집인원: 5명',
      '- 신청기간: 2026.12.01 ~ 2026.12.20',
      '- 마감일: 2026.12.20',
      '- 방문기간: 2026.12.22 ~ 2027.01.10',
      '- 선정발표: 2026.12.21 개별 연락',
      '※ 가이드: 사진 15장 이상, 협찬 표기 필수'
    ].join('\n');

    $('#ap-sample').addEventListener('click', function () {
      $('#ap-notice').value = SAMPLE_NOTICE;
      toast('예시 공고를 넣었어요. 자동 파싱을 눌러보세요!');
    });

    /* 초기 렌더 */
    renderSectorChips();
    renderHistory();
  }

  /* =========================================================
     6. 내보내기
     ========================================================= */
  const API = {
    parseNotice: parseNotice,
    buildReviews: buildReviews,
    buildOne: buildOne,
    buildApply: buildApply,
    detectMemoTags: detectMemoTags,
    toSentence: toSentence,
    charCount: charCount,
    SECTORS: SECTORS,
    TAGS: TAGS,
    CHANNELS: CHANNELS,
    HI: HI
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof global !== 'undefined') global.YebHelper = API;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
