(function () {
  'use strict';

  var DATA_FILE = 'data/site-data.json';
  var INSTITUTION_LABELS = { clinic: '动物诊所', hospital: '动物医院' };
  var ENTRANCE_LABELS = { yes: '有', no: '没有', unsure: '不确定' };
  var SURGERY_LABELS = { yes: '做', no: '不做', unsure: '不确定' };
  var STATUS_LABELS = { pass: '符合', gap: '还差', check: '需核对' };
  var STATUS_ICONS = { pass: 'check', gap: 'alert', check: 'info' };

  var state = {
    data: null,
    partnerId: '',
    partner: null,
    provinceId: '',
    province: null,
    lastResult: null
  };

  var dom = {};

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function init() {
    cacheDom();

    loadData()
      .then(function (data) {
        setup(data);
        bindEvents();
      })
      .catch(handleBootError);
  }

  function cacheDom() {
    dom.partnerPhoneLink = document.getElementById('partner-phone-link');
    dom.brandLogo = document.getElementById('brand-logo');
    dom.brandLogoFallback = document.getElementById('brand-logo-fallback');
    dom.brandLogoImage = document.getElementById('brand-logo-image');
    dom.themeColorMeta = document.querySelector('meta[name="theme-color"]');
    dom.bootError = document.getElementById('boot-error');

    dom.steps = Array.prototype.slice.call(document.querySelectorAll('.step'));
    dom.formSection = document.getElementById('selfcheck');
    dom.selfcheckForm = document.getElementById('selfcheck-form');
    dom.startButton = document.getElementById('start-check-button');
    dom.provinceSelect = document.getElementById('province');
    dom.areaInput = document.getElementById('area');
    dom.selfcheckErrorSummary = document.getElementById('selfcheck-error-summary');

    dom.resultSection = document.getElementById('result-section');
    dom.resultCard = document.getElementById('result-card');
    dom.resultBadge = document.getElementById('result-badge');
    dom.resultBadgeText = document.getElementById('result-badge-text');
    dom.resultTitle = document.getElementById('result-title');
    dom.resultSub = document.getElementById('result-sub');
    dom.resultCounts = document.getElementById('result-counts');
    dom.resultFacts = document.getElementById('result-facts');
    dom.resultListCount = document.getElementById('result-list-count');
    dom.checkList = document.getElementById('check-list');
    dom.editConditions = document.getElementById('edit-conditions');

    dom.leadCta = document.getElementById('lead-cta');
    dom.leadOpen = document.getElementById('lead-open');
    dom.leadSection = document.getElementById('lead-section');
    dom.leadTitle = document.getElementById('lead-title');
    dom.leadForm = document.getElementById('lead-form');
    dom.leadFormBody = document.getElementById('lead-form-body');
    dom.leadErrorSummary = document.getElementById('lead-error-summary');
    dom.leadName = document.getElementById('lead-name');
    dom.leadCity = document.getElementById('lead-city');
    dom.leadPhone = document.getElementById('lead-phone');
    dom.leadWechat = document.getElementById('lead-wechat');
    dom.leadConsent = document.getElementById('lead-consent');
    dom.leadSuccess = document.getElementById('lead-success');
    dom.leadSuccessTitle = document.getElementById('lead-success-title');
    dom.leadSuccessNote = document.getElementById('lead-success-note');
    dom.leadEdit = document.getElementById('lead-edit');
    dom.copyResultButton = document.getElementById('copy-result');
    dom.copyResultStatus = document.getElementById('copy-result-status');
    dom.leadBrief = document.getElementById('lead-brief');
    dom.leadCopy = document.getElementById('lead-copy');

  }

  function loadData() {
    var remotePromise;

    if (window.location.protocol === 'file:') {
    // file:// 下部分浏览器会拦截 fetch，直接使用内嵌数据。
      return Promise.resolve(readFallbackData());
    }

    remotePromise = fetch(DATA_FILE, { cache: 'no-store' }).then(function (response) {
      if (!response.ok) {
        throw new Error('数据文件读取失败：' + response.status);
      }
      return response.json();
    });

    return remotePromise
      .then(function (data) {
        if (!isValidData(data)) {
      throw new Error('数据格式不完整');
        }
        return data;
      })
      .catch(function () {
        return readFallbackData();
      });
  }

  function readFallbackData() {
    var fallbackElement = document.getElementById('site-data-fallback');
    if (!fallbackElement) {
      throw new Error('没有找到内嵌数据');
    }

    var data = JSON.parse(fallbackElement.textContent);
    if (!isValidData(data)) {
      throw new Error('内嵌数据格式不完整');
    }
    return data;
  }

  function isValidData(data) {
    return Boolean(
      data &&
      typeof data === 'object' &&
      data.meta &&
      data.defaults &&
      data.partners &&
      data.provinces &&
      Object.keys(data.partners).length > 0 &&
      Object.keys(data.provinces).length > 0
    );
  }

  function setup(data) {
    state.data = data;
    resolveContext();
    applyBranding();
    applyDataCopy();
    populateProvinceSelect();
    setStep(1);
    dom.startButton.disabled = false;
  }

  function resolveContext() {
    var data = state.data;
    var params = new URLSearchParams(window.location.search);
    var partnerIds = Object.keys(data.partners);
    var defaultPartnerId = data.defaults && data.defaults.partner;
    var requestedPartnerId = params.get('partner') || defaultPartnerId || partnerIds[0];
    var partnerId = Object.prototype.hasOwnProperty.call(data.partners, requestedPartnerId)
      ? requestedPartnerId
      : defaultPartnerId;

    if (!partnerId || !data.partners[partnerId]) {
      partnerId = partnerIds[0];
    }

    state.partnerId = partnerId;
    state.partner = data.partners[partnerId];

    var provinceIds = Object.keys(data.provinces);
    var requestedProvinceId =
      params.get('province') ||
      state.partner.province_id ||
      (data.defaults && data.defaults.province) ||
      provinceIds[0];
    var provinceId = requestedProvinceId;

    // 一页只开放该合作方所在省/市；?province= 只在合作方未绑定省份时用于切换样例。
    if (state.partner.province_id && data.provinces[state.partner.province_id]) {
      provinceId = state.partner.province_id;
    } else if (!data.provinces[provinceId]) {
      provinceId = (data.defaults && data.defaults.province) || provinceIds[0];
    }

    if (!data.provinces[provinceId]) {
    throw new Error('没有可用的省/市数据');
    }

    state.provinceId = provinceId;
    state.province = data.provinces[provinceId];

    if (!state.partner.name || !state.province.rules) {
      throw new Error('合作方或地区规则不完整');
    }
  }

  function applyBranding() {
    var partner = state.partner;
    var partnerName = String(partner.name || '合作方');
    var phone = String(partner.phone || '');
    var phoneDisplay = String(partner.phone_display || phone);
    var phoneDigits = phone.replace(/[^\d+]/g, '');

    textAll('[data-partner-name]', partnerName);
    textAll('[data-partner-phone]', phoneDisplay);
    textAll('[data-partner-phone-label]', String(partner.phone_label || '联系电话'));
    textAll('[data-partner-qr-label]', String(partner.qr_label || '二维码占位'));
    textAll('[data-partner-monogram]', String(partner.logo_text || 'LOGO'));

    document.title = partnerName + ' · 宠物医院开办条件自查';

    if (phoneDigits) {
      dom.partnerPhoneLink.href = 'tel:' + phoneDigits;
      dom.partnerPhoneLink.hidden = false;
      dom.partnerPhoneLink.setAttribute('aria-label', '拨打 ' + partnerName + ' 联系电话');
    } else {
      dom.partnerPhoneLink.hidden = true;
    }

    if (partner.logo_path) {
      dom.brandLogoImage.onload = function () {
        dom.brandLogoFallback.hidden = true;
        dom.brandLogoImage.hidden = false;
        dom.brandLogo.setAttribute('aria-label', partnerName + ' logo');
      };
      dom.brandLogoImage.onerror = function () {
        dom.brandLogoImage.hidden = true;
        dom.brandLogoFallback.hidden = false;
        dom.brandLogo.setAttribute('aria-label', '合作方 logo 占位');
      };
      dom.brandLogoImage.alt = partnerName + ' logo';
      dom.brandLogoImage.src = String(partner.logo_path);
    } else {
      dom.brandLogoImage.hidden = true;
      dom.brandLogoFallback.hidden = false;
    }

    var brand = partner.brand || {};
    var rootStyle = document.documentElement.style;
    if (isHexColor(brand.accent)) {
      rootStyle.setProperty('--brand', brand.accent);
    }
    if (isHexColor(brand.accent_dark)) {
      rootStyle.setProperty('--brand-dark', brand.accent_dark);
    }
    if (isHexColor(brand.navy)) {
      rootStyle.setProperty('--navy', brand.navy);
      if (dom.themeColorMeta) {
        dom.themeColorMeta.setAttribute('content', brand.navy);
      }
    }
  }

  function applyDataCopy() {
    var meta = state.data.meta || {};
    var province = state.province;
    var lastChecked = String(province.last_checked || meta.last_checked || '');
    var previewNotice = String(
      meta.demo_notice ||
      '数据截至 2026-12-22｜部分为官方转引/待原文确认｜不构成法律意见，以当地最新口径为准'
    );

    textAll('[data-maintainer]', String(meta.maintainer || '数据由开院通维护'));
    textAll(
      '[data-disclaimer]',
      String(meta.disclaimer || '只整理公开规定，不构成法律意见，以当地最新官方口径为准。')
    );
    textAll('[data-last-checked]', lastChecked);
    textAll('[data-province-label]', String(province.label || ''));
    textAll('[data-province-short]', String(province.short_label || province.label || ''));
    textAll('[data-preview-badge]', String(province.preview_badge || ''));
    textAll('[data-preview-notice]', previewNotice);
    textAll(
      '[data-select-hint]',
      String(province.select_hint || ('当前仅开放' + (province.label || '本地') + '。'))
    );
    textAll('[data-scope-note]', String(province.scope_note || ''));
    textAll('[data-evidence-level]', String(province.evidence_level || '未标注'));
    textAll('[data-confidence]', String(province.confidence || '未标注'));
    textAll('[data-missing-note]', String(province.missing || '未检索到'));

    var rules = province.rules || {};
    Array.prototype.slice.call(document.querySelectorAll('[data-rule]')).forEach(function (element) {
      var key = element.getAttribute('data-rule');
      var value = rules[key];
      if (typeof value === 'number' || typeof value === 'string') {
        element.textContent = String(value);
      }
    });

    if (!dom.leadCity.value) {
      dom.leadCity.value = String(province.label || '');
    }
  }

  function populateProvinceSelect() {
    var option = document.createElement('option');
    option.value = state.provinceId;
    option.textContent = String(state.province.label || state.provinceId);
    dom.provinceSelect.replaceChildren(option);
    dom.provinceSelect.value = state.provinceId;
  }

  function bindEvents() {
    dom.selfcheckForm.addEventListener('submit', handleSelfcheckSubmit);
    dom.selfcheckForm.addEventListener('input', handleSelfcheckEdit);
    dom.selfcheckForm.addEventListener('change', handleSelfcheckEdit);

    dom.leadOpen.addEventListener('click', openLeadForm);
    dom.leadForm.addEventListener('submit', handleLeadSubmit);
    dom.leadForm.addEventListener('input', handleLeadEdit);
    dom.leadForm.addEventListener('change', handleLeadEdit);
    dom.leadEdit.addEventListener('click', showLeadFormAgain);
    if (dom.copyResultButton) {
      dom.copyResultButton.addEventListener('click', copySelfCheckResult);
    }
    if (dom.leadCopy) {
      dom.leadCopy.addEventListener('click', copyLeadBrief);
    }

    dom.editConditions.addEventListener('click', function () {
      setStep(1);
      scrollToElement(dom.formSection);
      dom.areaInput.focus({ preventScroll: true });
    });

  }

  function readSelfcheckValues() {
    var formData = new FormData(dom.selfcheckForm);
    var areaRaw = String(formData.get('area') || '').trim();
    var vetsRaw = String(formData.get('vets') || '').trim();

    return {
      provinceId: String(formData.get('province') || state.provinceId),
      institutionType: String(formData.get('institutionType') || ''),
      areaRaw: areaRaw,
      areaM2: areaRaw === '' ? null : Number(areaRaw),
      vetsRaw: vetsRaw,
      vets: vetsRaw === '' ? null : Number(vetsRaw),
      entrance: String(formData.get('entrance') || ''),
      surgery: String(formData.get('surgery') || '')
    };
  }

  function validateSelfcheck(values) {
    var errors = {};

    if (!values.institutionType) {
      errors.institutionType = '请选择机构类型。';
    }

    if (values.areaRaw === '') {
      errors.area = '请填写使用面积。';
    } else if (!Number.isFinite(values.areaM2) || values.areaM2 <= 0) {
      errors.area = '请填写大于 0 的使用面积（㎡）。';
    } else if (values.areaM2 > 100000) {
      errors.area = '面积数值过大，请核对后再填。';
    }

    if (values.vetsRaw === '') {
      errors.vets = '请填写执业兽医师数。';
    } else if (!Number.isFinite(values.vets) || !Number.isInteger(values.vets) || values.vets < 0) {
      errors.vets = '请填写 0 或更大的整数。';
    } else if (values.vets > 10000) {
      errors.vets = '人数数值过大，请核对后再填。';
    }

    if (!values.entrance) {
      errors.entrance = '请选择独立出入口情况。';
    }

    if (!values.surgery) {
      errors.surgery = '请选择是否开展这类手术。';
    }

    return errors;
  }

  function renderSelfcheckErrors(errors) {
    var fieldNames = ['institutionType', 'area', 'vets', 'entrance', 'surgery'];

    Array.prototype.slice.call(dom.selfcheckForm.querySelectorAll('[data-error-for]')).forEach(function (element) {
      var key = element.getAttribute('data-error-for');
      var message = errors[key] || '';
      element.textContent = message;
      element.hidden = !message;
    });

    fieldNames.forEach(function (name) {
      setControlsInvalid(dom.selfcheckForm, name, Boolean(errors[name]));
    });

    renderErrorSummary(dom.selfcheckErrorSummary, Object.keys(errors).map(function (key) {
      return errors[key];
    }));
  }

  function clearSelfcheckFieldError(name) {
    Array.prototype.slice.call(dom.selfcheckForm.querySelectorAll('[data-error-for]')).forEach(function (element) {
      if (element.getAttribute('data-error-for') === name) {
        element.textContent = '';
        element.hidden = true;
      }
    });
    setControlsInvalid(dom.selfcheckForm, name, false);
    clearErrorSummary(dom.selfcheckErrorSummary);
  }

  function handleSelfcheckEdit(event) {
    if (!event.target || !event.target.name) {
      return;
    }
    clearSelfcheckFieldError(event.target.name);
  }

  function handleSelfcheckSubmit(event) {
    event.preventDefault();

    var values = readSelfcheckValues();
    var errors = validateSelfcheck(values);
    renderSelfcheckErrors(errors);

    if (Object.keys(errors).length > 0) {
      focusFirstInvalid(dom.selfcheckForm);
      return;
    }

    var result = evaluate(values);
    state.lastResult = { values: values, result: result };

    resetLeadFlow();
    renderResult(values, result);
    setStep(2);
    dom.resultSection.hidden = false;

    window.requestAnimationFrame(function () {
      scrollToElement(dom.resultSection);
      dom.resultTitle.focus({ preventScroll: true });
    });
  }

  function evaluate(values) {
    var province = state.province;
    var rules = province.rules || {};
    var sourceMap = province.source_map || {};
    var isHospital = values.institutionType === 'hospital';
    var institutionLabel = INSTITUTION_LABELS[values.institutionType] || '';
    var minArea = Number(isHospital ? rules.hospital_min_area_m2 : rules.clinic_min_area_m2);
    var minVets = Number(isHospital ? rules.vet_hospital_min : rules.vet_clinic_min);
    var areaGap = Math.max(0, minArea - values.areaM2);
    var vetsGap = Math.max(0, minVets - values.vets);
    var areaNote = isHospital
      ? String(rules.hospital_area_note || rules.area_note || '（不含兼营区域）')
      : String(rules.clinic_area_note || rules.area_note || '（不含兼营区域）');
    var areaLead = institutionLabel + '口径：使用面积不少于 ' + formatNumber(minArea) + '㎡' + areaNote + '。';
    var vetNote = rules.vet_note ? String(rules.vet_note) : '';
    var vetLead = institutionLabel + '口径：执业兽医师不少于 ' + formatNumber(minVets) + ' 名。' + vetNote;
    var items = [];

    function add(id, title, status, description, sourceKeys) {
      items.push({
        id: id,
        title: title,
        status: status,
        description: description,
        sourceKeys: Array.isArray(sourceKeys) ? sourceKeys : []
      });
    }

    add(
      'area',
      '使用面积（' + institutionLabel + '）',
      values.areaM2 >= minArea ? 'pass' : 'gap',
      values.areaM2 >= minArea
        ? areaLead + '你填写 ' +
          formatNumber(values.areaM2) + '㎡，达到该下限。'
        : areaLead + '你填写 ' +
          formatNumber(values.areaM2) + '㎡，还差 ' + formatNumber(areaGap) + '㎡。',
      sourceMap.area
    );

    add(
      'vets',
      '执业兽医师数',
      values.vets >= minVets ? 'pass' : 'gap',
      values.vets >= minVets
        ? vetLead + '你填写 ' +
          formatNumber(values.vets) + ' 名，达到该下限。'
        : vetLead + '你填写 ' +
          formatNumber(values.vets) + ' 名，还差 ' + formatNumber(vetsGap) + ' 名。',
      sourceMap.vets
    );

    var entranceStatus = values.entrance === 'yes' ? 'pass' : (values.entrance === 'no' ? 'gap' : 'check');
    var entranceDescription;
    if (values.entrance === 'yes') {
      entranceDescription = '你选择“有独立出入口”。仍需核对：出入口不设在居民住宅楼内或院内，也不与同一建筑物的其他用户共用通道。';
    } else if (values.entrance === 'no') {
      entranceDescription = '你选择“没有独立出入口”，与独立出入口要求不符；出入口也不得设在居民住宅楼内或院内，不得与同楼其他用户共用通道。';
    } else {
      entranceDescription = '你选择“不确定”。需核对是否有独立出入口，且不设在居民住宅楼内或院内，不与同一建筑物的其他用户共用通道。';
    }
    add('entrance', '独立出入口', entranceStatus, entranceDescription, sourceMap.entrance);

    var surgeryStatus;
    var surgeryDescription;
    if (values.surgery === 'yes' && !isHospital) {
      surgeryStatus = 'gap';
      surgeryDescription = '动物诊所开展颅腔、胸腔、腹腔手术，与“仅动物医院可开展”的本页口径不符；如计划开展，机构类型需为动物医院。';
    } else if (values.surgery === 'unsure') {
      surgeryStatus = 'check';
      surgeryDescription = isHospital
        ? '你选择“不确定”。动物医院可开展这类手术；如实际开展，仍需具备布局合理的手术室和手术设备。'
        : '你选择“不确定”。动物诊所不能开展颅腔、胸腔、腹腔手术；如计划开展，机构类型需为动物医院。';
    } else {
      surgeryStatus = 'pass';
      surgeryDescription = values.surgery === 'yes'
        ? '你选择开展这类手术。动物医院可开展，但仍需具备布局合理的手术室和手术设备。'
        : '你选择不开展这类手术。即使不开展，动物诊所和动物医院也需核对手术室和手术设备要求。';
    }
    add('surgery', '颅腔、胸腔、腹腔手术', surgeryStatus, surgeryDescription, sourceMap.surgery);

    var distance = Number(rules.distance_from_farms_m);
    add(
      'distance',
      '选址距离（≥' + formatNumber(distance) + ' 米）',
      'check',
      '需核对选址与动物饲养场、动物屠宰加工场所、经营动物的集贸市场均不少于 ' + formatNumber(distance) + ' 米。',
      sourceMap.distance
    );

    var functionalAreas = (Array.isArray(rules.functional_areas) && rules.functional_areas.length > 0)
      ? rules.functional_areas.join('、')
      : '诊疗室、隔离室、药房';
    add(
      'functional',
      '功能区与手术室',
      'check',
      '需具备布局合理的' + functionalAreas + '等功能区，以及手术室和手术设备。',
      sourceMap.functional
    );

    var equipment = (Array.isArray(rules.equipment) && rules.equipment.length > 0)
      ? rules.equipment.join('、')
      : '诊断、消毒、冷藏、常规化验、污水处理';
    var wasteAndIsolation = (Array.isArray(rules.waste_and_isolation) && rules.waste_and_isolation.length > 0)
      ? rules.waste_and_isolation.join('、')
      : '诊疗废弃物暂存处理设施、染疫或疑似染疫动物隔离控制措施及设施设备';
    add(
      'equipment',
      '设备与隔离设施',
      'check',
      '需具备' + equipment + '等器械设备，以及' + wasteAndIsolation + '。',
      sourceMap.equipment
    );

    if (isHospital) {
      add(
        'hospital_equipment',
        '动物医院专项设备',
        'check',
        '动物医院还需具备' + String(rules.hospital_equipment || 'X 光机或 B 超等器械设备') + '。',
        sourceMap.hospital_equipment
      );
    }

    var approval = rules.approval || {};
    var approvalParts = [];
    if (approval.legal_time) {
      approvalParts.push(
        '法定办结 ' + approval.legal_time +
        (approval.legal_time_note ? '（' + approval.legal_time_note + '）' : '')
      );
    }
    if (approval.promised_time) {
      approvalParts.push(
        '承诺办结 ' + approval.promised_time +
        (approval.promised_time_note ? '（' + approval.promised_time_note + '）' : '')
      );
    } else if (approval.promised_note) {
      approvalParts.push(String(approval.promised_note));
    }
    if (approval.notice_commitment_time) {
      approvalParts.push('告知承诺办理 ' + approval.notice_commitment_time);
    }
    var approvalLead = approvalParts.length > 0
      ? '审批时限：' + approvalParts.join('；') + '。'
      : '办事指南列明的审批时限需核对。';
    var validityText = String(approval.validity || '数据未载明，需核对');
    add(
      'approval',
      '审批时限与许可证有效期',
      'check',
      approvalLead + '许可证有效期/延续：' + validityText +
        (/[。；;]$/.test(validityText) ? '' : '。'),
      sourceMap.approval
    );

    add(
      'local_extra',
      '地方其他要求',
      'check',
      String(rules.local_extra_note || '请向受理窗口确认当地是否有额外要求。'),
      sourceMap.local_extra
    );

    var counts = { pass: 0, gap: 0, check: 0 };
    items.forEach(function (item) {
      counts[item.status] += 1;
    });

    var status;
    var headline;
    var subtitle;
    var badgeText;

    if (counts.gap > 0) {
      status = 'gap';
      headline = '还差 ' + counts.gap + ' 项';
      subtitle = '自动比对发现 ' + counts.gap + ' 项与本页口径不一致' +
        (counts.check > 0 ? '；另有 ' + counts.check + ' 项需核对。' : '。');
      badgeText = '还差 ' + counts.gap + ' 项';
    } else if (counts.check > 0) {
      status = 'check';
      headline = '可能符合';
      subtitle = '自动比对未发现明显硬性缺项；另有 ' + counts.check + ' 项需核对后再判断。';
      badgeText = '需核对';
    } else {
      status = 'pass';
      headline = '可能符合';
      subtitle = '自动比对未发现明显硬性缺项；仍以实际审批为准。';
      badgeText = '可能符合';
    }

    return {
      items: items,
      counts: counts,
      status: status,
      headline: headline,
      subtitle: subtitle,
      badgeText: badgeText
    };
  }

  function renderResult(values, result) {
    dom.resultCard.setAttribute('data-status', result.status);

    dom.resultBadge.className = 'status-badge status-badge--' + result.status;
    dom.resultBadgeText.textContent = result.badgeText;
    var badgeUse = dom.resultBadge.querySelector('use');
    if (badgeUse) {
      badgeUse.setAttribute('href', '#icon-' + STATUS_ICONS[result.status]);
    }

    dom.resultTitle.textContent = '初步看：' + result.headline;
    dom.resultSub.textContent = result.subtitle;

    dom.resultCounts.replaceChildren(
      makeCountChip('pass', result.counts.pass),
      makeCountChip('gap', result.counts.gap),
      makeCountChip('check', result.counts.check)
    );

    var facts = [
      ['机构类型', INSTITUTION_LABELS[values.institutionType] || '—'],
      ['使用面积', formatNumber(values.areaM2) + ' ㎡'],
      ['执业兽医师', formatNumber(values.vets) + ' 名'],
      ['独立出入口', ENTRANCE_LABELS[values.entrance] || '—'],
      ['手术类型', SURGERY_LABELS[values.surgery] || '—']
    ];
    dom.resultFacts.replaceChildren.apply(
      dom.resultFacts,
      facts.map(function (fact) {
        return node('div', { className: 'fact' },
          node('dt', { text: fact[0] }),
          node('dd', { text: fact[1] })
        );
      })
    );

    dom.resultListCount.textContent = '共 ' + result.items.length + ' 条 · 每条附依据与核对日期';
    dom.checkList.replaceChildren.apply(
      dom.checkList,
      result.items.map(function (item) {
        return renderCheckItem(item);
      })
    );
  }

  function renderCheckItem(item) {
    var statusLabel = STATUS_LABELS[item.status] || '需核对';
    var statusBadge = node('span', { className: 'status-badge status-badge--' + item.status },
      svgIcon(STATUS_ICONS[item.status] || 'info'),
      node('span', { text: statusLabel })
    );

    return node('li', { className: 'check-item check-item--' + item.status },
      node('div', { className: 'check-icon', attrs: { 'aria-hidden': 'true' } },
        svgIcon(STATUS_ICONS[item.status] || 'info')
      ),
      node('div', { className: 'check-body' },
        node('div', { className: 'check-head' },
          node('h4', { className: 'check-title', text: item.title }),
          statusBadge
        ),
        node('p', { className: 'check-desc', text: item.description }),
        renderSources(item.sourceKeys)
      )
    );
  }

  function renderSources(sourceKeys) {
    var province = state.province;
    var allSources = Array.isArray(province.sources) ? province.sources : [];
    var sourceById = {};
    allSources.forEach(function (source) {
      if (source && source.id) {
        sourceById[source.id] = source;
      }
    });

    var sourceLine = node('div', { className: 'check-source' },
      node('span', { className: 'source-label', text: '依据：' })
    );

    var added = 0;
    (Array.isArray(sourceKeys) ? sourceKeys : []).forEach(function (key) {
      var source = sourceById[key];
      if (!source) {
        return;
      }
      var safeUrl = safeSourceUrl(source.url);
      if (!safeUrl) {
        return;
      }
      if (added > 0) {
        sourceLine.append(node('span', { className: 'source-sep', text: '·' }));
      }
      var sourceMeta = [];
      if (source.publisher) {
        sourceMeta.push(String(source.publisher));
      }
      if (source.publish_date) {
        sourceMeta.push('发布/更新：' + String(source.publish_date));
      }
      if (source.document_no) {
        sourceMeta.push(String(source.document_no));
      }
      var linkProps = {
        href: safeUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
        text: String(source.title || safeUrl)
      };
      if (sourceMeta.length > 0) {
        linkProps.attrs = { title: sourceMeta.join(' · ') };
      }
      sourceLine.append(node('a', linkProps));
      if (source.publisher) {
        sourceLine.append(node('span', {
          className: 'source-publisher',
          text: '（' + String(source.publisher) + '）'
        }));
      }
      added += 1;
    });

    if (added === 0) {
      sourceLine.append(node('span', { text: '条款出处待补' }));
    }

    sourceLine.append(node('span', { className: 'source-sep', text: '·' }));
    sourceLine.append(node('span', {
      className: 'check-date',
      text: '最后核对 ' + String(province.last_checked || '')
    }));

    return sourceLine;
  }

  function openLeadForm() {
    if (!state.lastResult) {
      return;
    }

    dom.leadCta.hidden = true;
    dom.leadSection.hidden = false;
    dom.leadOpen.setAttribute('aria-expanded', 'true');
    setStep(3);

    window.requestAnimationFrame(function () {
      scrollToElement(dom.leadSection);
      dom.leadTitle.focus({ preventScroll: true });
    });
  }

  function resetLeadFlow() {
    dom.leadForm.reset();
    if (!dom.leadCity.value) {
      dom.leadCity.value = String(state.province.label || '');
    }
    dom.leadSection.hidden = true;
    dom.leadCta.hidden = false;
    dom.leadOpen.setAttribute('aria-expanded', 'false');
    dom.leadFormBody.hidden = false;
    dom.leadSuccess.hidden = true;
    dom.leadSuccessNote.hidden = true;
    dom.leadSuccessNote.textContent = '';
    clearLeadErrors();
    clearErrorSummary(dom.leadErrorSummary);
  }

  function readLeadValues() {
    var formData = new FormData(dom.leadForm);

    return {
      name: String(formData.get('name') || '').trim(),
      city: String(formData.get('city') || '').trim(),
      phone: String(formData.get('phone') || '').trim(),
      wechat: String(formData.get('wechat') || '').trim(),
      opening: String(formData.get('opening') || '').trim(),
      consent: dom.leadConsent.checked
    };
  }

  function validateLead(values) {
    var errors = {};

    if (!values.phone && !values.wechat) {
      errors.contact = '请至少填写电话或微信中的一项。';
    }
    if (!values.city) {
      errors.city = '请填写所在城市。';
    }
    if (!values.consent) {
      errors.consent = '请先勾选同意，我们才能把信息转给 ' + state.partner.name + '。';
    }

    return errors;
  }

  function renderLeadErrors(errors) {
    Array.prototype.slice.call(dom.leadForm.querySelectorAll('[data-lead-error]')).forEach(function (element) {
      var key = element.getAttribute('data-lead-error');
      var message = errors[key] || '';
      element.textContent = message;
      element.hidden = !message;
    });

    setControlInvalid(dom.leadCity, Boolean(errors.city));
    setControlInvalid(dom.leadPhone, Boolean(errors.contact));
    setControlInvalid(dom.leadWechat, Boolean(errors.contact));
    setControlInvalid(dom.leadConsent, Boolean(errors.consent));

    renderErrorSummary(dom.leadErrorSummary, Object.keys(errors).map(function (key) {
      return errors[key];
    }));
  }

  function clearLeadErrors() {
    Array.prototype.slice.call(dom.leadForm.querySelectorAll('[data-lead-error]')).forEach(function (element) {
      element.textContent = '';
      element.hidden = true;
    });
    setControlInvalid(dom.leadCity, false);
    setControlInvalid(dom.leadPhone, false);
    setControlInvalid(dom.leadWechat, false);
    setControlInvalid(dom.leadConsent, false);
  }

  function handleLeadEdit(event) {
    if (!event.target || !event.target.name) {
      return;
    }

    var name = event.target.name;
    var key = name === 'phone' || name === 'wechat' ? 'contact' : name;
    if (key !== 'city' && key !== 'contact' && key !== 'consent') {
      return;
    }

    Array.prototype.slice.call(dom.leadForm.querySelectorAll('[data-lead-error]')).forEach(function (element) {
      if (element.getAttribute('data-lead-error') === key) {
        element.textContent = '';
        element.hidden = true;
      }
    });

    if (key === 'contact') {
      setControlInvalid(dom.leadPhone, false);
      setControlInvalid(dom.leadWechat, false);
    } else if (key === 'city') {
      setControlInvalid(dom.leadCity, false);
    } else if (key === 'consent') {
      setControlInvalid(dom.leadConsent, false);
    }

    clearErrorSummary(dom.leadErrorSummary);
  }

  function buildSelfCheckSummary(includeAsk) {
    if (!state.lastResult || !state.lastResult.result) {
      return '';
    }
    var values = state.lastResult.values || {};
    var result = state.lastResult.result;
    var lines = [];
    lines.push('我在' + (state.province.label || '') + '准备开' +
      (INSTITUTION_LABELS[values.institutionType] || '动物诊疗机构') + '：');
    lines.push('面积 ' + formatNumber(values.areaM2) + '㎡；执业兽医师 ' + formatNumber(values.vets) +
      ' 名；独立出入口：' + (ENTRANCE_LABELS[values.entrance] || '—') +
      '；颅腔、胸腔、腹腔手术：' + (SURGERY_LABELS[values.surgery] || '—') + '。');
    lines.push('自查结果：' + result.headline + '。');
    var gaps = [];
    var checks = [];
    (result.items || []).forEach(function (item) {
      if (item.status === 'gap') {
        gaps.push(item.title);
      } else if (item.status === 'check') {
        checks.push(item.title);
      }
    });
    if (gaps.length) {
      lines.push('还差：' + gaps.join('、') + '。');
    }
    if (checks.length) {
      lines.push('还需核对：' + checks.join('、') + '。');
    }
    if (includeAsk !== false) {
      lines.push('想请' + (state.partner.name || '本地服务商') + '的顾问帮我看一下怎么补齐。');
    }
    return lines.join('\n');
  }

  function buildLeadBrief(record) {
    return [
      buildSelfCheckSummary(false),
      '',
      '称呼：' + (record.lead.name || '未填'),
      '城市：' + (record.lead.city || '未填'),
      '电话：' + (record.lead.phone || '未填'),
      '微信：' + (record.lead.wechat || '未填'),
      '计划开店时间：' + (record.lead.openingTime || '未填'),
      '同意由 ' + record.partnerName + ' 联系我。',
      '',
      '页面：' + window.location.href
    ].join('\n');
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () {
        return true;
      }).catch(function () {
        return fallbackCopyText(text);
      });
    }
    return Promise.resolve(fallbackCopyText(text));
  }

  function fallbackCopyText(text) {
    try {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch (error) {
      return false;
    }
  }

  function showCopyStatus(message) {
    if (!dom.copyResultStatus) {
      return;
    }
    dom.copyResultStatus.hidden = false;
    dom.copyResultStatus.textContent = message;
    window.setTimeout(function () {
      dom.copyResultStatus.hidden = true;
      dom.copyResultStatus.textContent = '';
    }, 5000);
  }

  function copySelfCheckResult() {
    var text = buildSelfCheckSummary(true);
    if (!text) {
      showCopyStatus('先完成自查，再复制结果。');
      return;
    }
    copyText(text).then(function (ok) {
      showCopyStatus(ok ? '已复制。粘贴到微信发给顾问即可。' : '复制失败，请手动选择结果文字复制。');
    });
  }

  function copyLeadBrief() {
    var text = dom.leadBrief ? dom.leadBrief.textContent : '';
    if (!text) {
      return;
    }
    copyText(text).then(function (ok) {
      dom.leadSuccessNote.hidden = false;
      dom.leadSuccessNote.textContent = ok
        ? '已复制。粘贴到微信发给顾问即可。'
        : '复制失败，请手动选择上面的文字复制。';
    });
  }

  function handleLeadSubmit(event) {
    event.preventDefault();

    var values = readLeadValues();
    var errors = validateLead(values);
    renderLeadErrors(errors);

    if (Object.keys(errors).length > 0) {
      focusFirstInvalid(dom.leadForm);
      return;
    }

    var record = buildLeadRecord(values);
    var brief = buildLeadBrief(record);

    dom.leadFormBody.hidden = true;
    dom.leadSuccess.hidden = false;
    if (dom.leadBrief) {
      dom.leadBrief.textContent = brief;
      dom.leadBrief.hidden = false;
    }
    dom.leadSuccessNote.hidden = true;
    dom.leadSuccessNote.textContent = '';

    scrollToElement(dom.leadSuccess);
    dom.leadSuccessTitle.focus({ preventScroll: true });
  }

  function buildLeadRecord(values) {
    var now = new Date();
    var selfCheck = state.lastResult ? state.lastResult.values : {};
    var result = state.lastResult ? state.lastResult.result : null;

    return {
      preview: true,
      id: 'preview-' + now.getTime() + '-' + Math.random().toString(36).slice(2, 8),
      createdAt: now.toISOString(),
      partnerId: state.partnerId,
      partnerName: state.partner.name,
      provinceId: state.provinceId,
      provinceLabel: state.province.label,
      selfCheck: {
        institutionType: selfCheck.institutionType || '',
        institutionTypeLabel: INSTITUTION_LABELS[selfCheck.institutionType] || '',
        areaM2: selfCheck.areaM2 == null ? null : selfCheck.areaM2,
        vets: selfCheck.vets == null ? null : selfCheck.vets,
        entrance: selfCheck.entrance || '',
        entranceLabel: ENTRANCE_LABELS[selfCheck.entrance] || '',
        surgery: selfCheck.surgery || '',
        surgeryLabel: SURGERY_LABELS[selfCheck.surgery] || ''
      },
      result: result ? {
        status: result.status,
        headline: result.headline,
        badge: result.badgeText,
        counts: result.counts
      } : null,
      lead: {
        name: values.name,
        city: values.city,
        phone: values.phone,
        wechat: values.wechat,
        openingTime: values.opening,
        consentToContact: values.consent
      },
      consent: {
        granted: true,
        grantedAt: now.toISOString(),
        scope: '同意将本次填写的信息转给 ' + state.partner.name + '，并同意其通过电话或微信联系我。'
      },
      source: {
        page: window.location.pathname + window.location.search,
        channel: 'white-label-preview'
      }
    };
  }

  function showLeadFormAgain() {
    dom.leadSuccess.hidden = true;
    dom.leadFormBody.hidden = false;
    scrollToElement(dom.leadSection);
    dom.leadName.focus({ preventScroll: true });
  }

  function renderErrorSummary(container, messages) {
    var list = Array.isArray(messages) ? messages.filter(Boolean) : [];
    container.replaceChildren();

    if (list.length === 0) {
      container.hidden = true;
      return;
    }

    var wrapper = document.createElement('div');
    var title = document.createElement('p');
    title.textContent = '请检查以下内容：';
    var items = document.createElement('ul');
    list.forEach(function (message) {
      var item = document.createElement('li');
      item.textContent = message;
      items.appendChild(item);
    });
    wrapper.appendChild(title);
    wrapper.appendChild(items);
    container.appendChild(wrapper);
    container.hidden = false;
  }

  function clearErrorSummary(container) {
    if (!container) {
      return;
    }
    container.replaceChildren();
    container.hidden = true;
  }

  function setControlsInvalid(form, name, invalid) {
    Array.prototype.slice.call(form.querySelectorAll('[name]')).forEach(function (control) {
      if (control.name === name) {
        setControlInvalid(control, invalid);
      }
    });
  }

  function setControlInvalid(control, invalid) {
    if (!control) {
      return;
    }
    if (invalid) {
      control.setAttribute('aria-invalid', 'true');
    } else {
      control.removeAttribute('aria-invalid');
    }
  }

  function focusFirstInvalid(form) {
    var invalid = form.querySelector('[aria-invalid="true"]');
    if (invalid) {
      invalid.focus();
    }
  }

  function makeCountChip(status, count) {
    return node('span', { className: 'count-chip count-chip--' + status },
      node('span', { text: STATUS_LABELS[status] }),
      node('strong', { text: String(count) })
    );
  }

  function setStep(step) {
    dom.steps.forEach(function (element) {
      var number = Number(element.getAttribute('data-step'));
      element.classList.toggle('is-active', number === step);
      element.classList.toggle('is-done', number < step);
      if (number === step) {
        element.setAttribute('aria-current', 'step');
      } else {
        element.removeAttribute('aria-current');
      }
    });
  }

  function scrollToElement(element) {
    if (!element) {
      return;
    }
    element.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start'
    });
  }

  function prefersReducedMotion() {
    return Boolean(
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function handleBootError(error) {
    if (dom.bootError) {
    dom.bootError.textContent = '数据加载失败，请刷新重试；若仍无法使用，请通过页面上的联系方式联系合作方。';
      dom.bootError.hidden = false;
    }
    if (dom.startButton) {
      dom.startButton.disabled = true;
    }
    if (window.console && typeof window.console.error === 'function') {
      window.console.error('[preview] 初始化失败', error);
    }
  }

  function textAll(selector, text) {
    Array.prototype.slice.call(document.querySelectorAll(selector)).forEach(function (element) {
      element.textContent = text;
    });
  }

  function isHexColor(value) {
    return typeof value === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value);
  }

  function safeSourceUrl(value) {
    try {
      var url = new URL(String(value));
      if (url.protocol === 'https:' || url.protocol === 'http:') {
        return url.href;
      }
    } catch (error) {
      return '';
    }
    return '';
  }

  function formatNumber(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return String(value);
    }
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
  }

  function node(tag, properties) {
    var element = document.createElement(tag);
    var children = Array.prototype.slice.call(arguments, 2);

    if (properties) {
      Object.keys(properties).forEach(function (key) {
        var value = properties[key];
        if (value == null) {
          return;
        }
        if (key === 'className') {
          element.className = value;
        } else if (key === 'text') {
          element.textContent = value;
        } else if (key === 'attrs') {
          Object.keys(value).forEach(function (attribute) {
            element.setAttribute(attribute, value[attribute]);
          });
        } else if (key === 'dataset') {
          Object.assign(element.dataset, value);
        } else {
          element[key] = value;
        }
      });
    }

    children.forEach(function (child) {
      if (child == null) {
        return;
      }
      element.append(child.nodeType ? child : document.createTextNode(String(child)));
    });

    return element;
  }

  function svgIcon(name) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    use.setAttribute('href', '#icon-' + name);
    svg.appendChild(use);
    return svg;
  }
}());
