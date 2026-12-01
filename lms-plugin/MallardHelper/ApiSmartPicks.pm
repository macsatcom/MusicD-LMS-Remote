package Plugins::MallardHelper::ApiSmartPicks;

# SMART PICKS, SERVED BY LYRION (bug-list item 70, Step 5) — the cards' actions, as the server's lib/smartsources.js routes:
#   POST /mallard/api/smart-picks/play   { artist, album, service?, url?, kind: play_now|queue, zone_or_output_id }
#   POST /mallard/api/smart-picks/add    { artist, album, service?, url? }   → { ok, artist, album, service, said }
#   POST /mallard/api/smart-picks/later  { artist, album, service?, url?, list? } → { ok, list, said }
#   GET  /mallard/api/smart-picks             { day, building, service_ready, later, stretch_note, picks } — a build kicked when
#                                              the day has none (SmartBuild.pm)
#   POST /mallard/api/smart-picks/rebuild     { ok, building } · smart-picks/block { artist } → { ok, artist, removed }
#   GET|POST /mallard/api/settings/smart-picks { enabled, hour, add_to, auto_add[, later_installed, service_ready] }
#   GET  /mallard/api/smart-picks/why          { why } — the last build's record (Why these picks)
#   GET  /mallard/api/smart-picks/tune?names=  the Tune sheet: the Tune, each named artist's More/Never, the listening's genres
#                                              and decades · POST smart-picks/tune { tune } · POST smart-picks/tune/artist
#                                              { name, as, names? } — saved, then today's picks rebuilt (adding nothing)
#   GET  /mallard/api/smart-picks/album?artist=&album=&service=  a pick's own album page: Qobuz's as its browser's row
#                                              (a token), another service's as the engine's row ({ app })
# Each card's action finds the pick again on its own service (SmartSources.pm): by its id through the helper first.
# While a server mirrors the store it builds the picks and keeps the settings: the plugin's writes are refused then.

use strict;
use utf8;
use JSON::XS ();
use Time::HiRes ();
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::SmartBuild;
use Plugins::MallardHelper::SmartSources;
use Plugins::MallardHelper::SmartStore;

sub routes { ('smart-picks' => \&_picks, 'settings/smart-picks' => \&_settings, 'smart-picks/why' => \&_why, 'smart-picks/tune' => \&_tune, 'smart-picks/album' => \&_album) }
sub posts { ('smart-picks/play' => \&_play, 'smart-picks/add' => \&_add, 'smart-picks/later' => \&_later, 'smart-picks/rebuild' => \&_rebuild,
	'smart-picks/block' => \&_block, 'settings/smart-picks' => \&_setSettings, 'smart-picks/tune' => \&_setTune, 'smart-picks/tune/artist' => \&_tuneArtist) }

sub _player { Plugins::MallardHelper::ApiApps::player(@_) }
sub _name { Plugins::MallardHelper::SmartSources::nameOf(@_) }
sub _gone { "Couldn\x{2019}t find that album on " . _name(shift) . ' any more' }
# A failure as the server answers one: its own status and words, else 502 "<Service> didn't answer".
sub _fail { my ($done, $service, $status, $err) = @_; $status ? $done->($status, { error => $err }) : $done->(502, { error => _name($service) . " didn\x{2019}t answer" }) }

# A pick as a card shows it: its badge and "in its library" derived now; the library's album (offset, its own strings) when
# the library has it. A cover with only an image key points at this plugin's own /mallard/api/image.
sub _json {
	my ($p, $added, $ix) = @_;
	my $ik = $p->{image_key};
	my $out = { kind => $p->{kind}, artist => $p->{artist}, mbid => $p->{mbid}, album => $p->{album},
		image => ($p->{image} || ($ik ? '/api/image/' . Plugins::MallardHelper::JS::encodeURIComponent($ik) . '?size=400' : undef)), reason => $p->{reason}, genre => $p->{genre},
		seeds => $p->{seeds} || [], service => $p->{service} || 'qobuz', source => Plugins::MallardHelper::SmartStore::pickSource($p, undef), url => $p->{url} || undef,
		added => (defined $added ? ($added ? \1 : \0) : undef), offset => undef, id => undef, library_title => undef, library_subtitle => undef, image_key => $ik || undef };
	my $want = Plugins::MallardHelper::JS::truthy($p->{album}) ? Plugins::MallardHelper::QobuzMenu::favKey($p->{album}, $p->{artist}) : undef;
	my $rec = defined $want && $ix ? Plugins::MallardHelper::QobuzMenu::recordByFavKey($ix->{records}, $want) : undef;
	if ($rec) { @$out{qw(offset id library_title library_subtitle)} = (0 + $rec->{offset}, $rec->{id}, $rec->{title}, $rec->{subtitle}); $out->{image_key} = $rec->{image_key} || undef; $out->{source} = Plugins::MallardHelper::SmartStore::pickSource($p, $rec) }
	return $out;
}

my ($lastAnswer, $asking);   # _picks' kept answer (below)
sub _picks {
	my ($q, $done) = @_;
	my $day = Plugins::MallardHelper::SmartBuild::dayKey();
	my ($all) = Plugins::MallardHelper::SmartBuild::picksDoc();
	my $rows = Plugins::MallardHelper::SmartStore::readDay($all, $day);
	my $building = !@$rows ? Plugins::MallardHelper::SmartBuild::kick($day, 0) : 0;
	my $pid = _player();
	my $answer = sub {
		my ($usable, $added) = @_;
		Plugins::MallardHelper::ApiListenLater::installed(sub {
			my $later = shift;
			Plugins::MallardHelper::Index::ready(sub {
				my $ix = shift;
				my $att = Plugins::MallardHelper::SmartStore::attempted($all, $day);
				my $i = 0;
				$done->(200, { day => $day, building => ($building ? \1 : \0), service_ready => ($usable ? \1 : \0), later => ($later ? \1 : \0),
					stretch_note => (@$rows && $att && Plugins::MallardHelper::JS::truthy($att->{stretch}) ? Plugins::MallardHelper::JS::str($att->{stretch}) : undef),
					picks => [ map { _json($_, $added->[ $i++ ], $ix) } @$rows ] });
			});
		});
	};
	return $answer->(0, []) unless length $pid;
	# THE CARDS AT ONCE (the owner's sluggish screens, 1 Dec: 7–10 s): whether a service is usable and each pick in its
	# library are asked of Qobuz and TIDAL over the network; what was found for these same picks, this player and the same
	# GEN (SmartSources: any add or remove moves it) answers now, and is asked again behind it once 2 minutes old.
	my $sig = join "\x1f", $day, $pid, $Plugins::MallardHelper::SmartSources::GEN, map { ($_->{artist} // '') . '/' . ($_->{album} // '') . '/' . ($_->{service} // '') } @$rows;
	my $ask = sub {
		my $cb = shift;
		Plugins::MallardHelper::SmartSources::services($pid, sub {
			my $usable = @{ shift() } ? 1 : 0;
			my $keep = sub { my $added = shift; $lastAnswer = { sig => $sig, at => time(), usable => $usable, added => $added }; $cb->($usable, $added) };
			return $keep->([]) unless $usable && @$rows;
			Plugins::MallardHelper::SmartSources::added($rows, $pid, $keep);
		});
	};
	if ($lastAnswer && $lastAnswer->{sig} eq $sig) {
		$answer->($lastAnswer->{usable}, $lastAnswer->{added});
		if (time() - $lastAnswer->{at} > 120 && !$asking) { $asking = 1; $ask->(sub { $asking = 0 }) }
		return;
	}
	$ask->($answer);
}

sub _rebuild { my ($q, $done) = @_; $done->(200, Plugins::MallardHelper::SmartBuild::rebuild(0)) }

# "Not for me": never this artist again, and their cards away now.
sub _block {
	my ($q, $done) = @_;
	my $artist = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::truthy($q->{artist}) ? Plugins::MallardHelper::JS::str($q->{artist}) : '');
	return $done->(400, { error => 'artist required' }) unless length $artist;
	my $canon = Plugins::MallardHelper::Search::artistKey($artist);
	return $done->(400, { error => 'unrecognisable artist name' }) unless defined $canon && length $canon;
	my $removed = Plugins::MallardHelper::SmartBuild::changePicks(sub { Plugins::MallardHelper::SmartStore::block($_[0], $canon, $artist, $_[1]); Plugins::MallardHelper::SmartStore::deleteByCanon($_[0], $canon, $_[1]) });
	return $done->(409, { error => 'The Mallard server keeps your Smart Picks while it runs: do this there', server => \1 }) unless defined $removed;
	$done->(200, { ok => \1, artist => $artist, removed => 0 + $removed });
}

sub _settingsOut { my $a = Plugins::MallardHelper::SmartBuild::addTo(); (enabled => (Plugins::MallardHelper::SmartBuild::enabled() ? \1 : \0), hour => 0 + Plugins::MallardHelper::SmartBuild::hour(), add_to => $a, auto_add => ($a eq 'library' ? \1 : \0)) }

sub _settings {
	my ($q, $done) = @_;
	my $pid = _player();
	Plugins::MallardHelper::ApiListenLater::installed(sub {
		my $later = shift;
		my $out = sub { $done->(200, { _settingsOut(), later_installed => ($later ? \1 : \0), service_ready => (shift() ? \1 : \0) }) };
		return $out->(0) unless length $pid;
		Plugins::MallardHelper::SmartSources::services($pid, sub { $out->(@{ shift() } ? 1 : 0) });
	});
}

sub _setSettings {
	my ($q, $done) = @_;
	my %patch;
	if (exists $q->{hour}) {
		my $c = $q->{hour};
		my $h = defined $c && !ref $c && "$c" =~ /^\s*([+-]?[0-9]+)/ ? 0 + $1 : undef;   # parseInt
		return $done->(400, { error => 'hour must be 0-23' }) unless defined $h && $h >= 0 && $h <= 23;
		$patch{smartPicksHour} = $h;
	}
	my $at = $q->{add_to};
	if (defined $at && !ref $at && grep { $_ eq $at } qw(off library later)) { $patch{smartPicksAddTo} = $at }
	elsif (exists $q->{auto_add}) { $patch{smartPicksAddTo} = Plugins::MallardHelper::JS::truthy($q->{auto_add}) ? 'library' : 'off' }
	$patch{smartPicks} = Plugins::MallardHelper::JS::truthy($q->{enabled}) ? \1 : \0 if exists $q->{enabled};
	if (%patch) { Plugins::MallardHelper::ApiSettings::_save(\%patch, $done) or return }
	$done->(200, { ok => \1, _settingsOut() });
}

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }

sub _why { my ($q, $done) = @_; my ($hit, $why) = Plugins::MallardHelper::SmartBuild::cacheGet('why'); $done->(200, { why => ($hit ? $why : undef) }, { 'Cache-Control' => 'no-store' }) }

# What the Tune sheet shows, to [cb]: the Tune, each of [names]' More/Never, the listening's genres and decades, the labels.
sub _view {
	my ($names, $cb) = @_;
	my $t = Plugins::MallardHelper::SmartBuild::tune();
	Plugins::MallardHelper::SmartBuild::hubSet(sub {
		my $hubs = shift || {};
		Plugins::MallardHelper::Index::ready(sub {
			my $ix = shift;
			my ($plays) = Plugins::MallardHelper::Store::doc('plays');
			my $l = Plugins::MallardHelper::SmartListen::listened($ix ? $ix->{records} : [], ref $plays eq 'ARRAY' ? $plays : [], $hubs, int(Time::HiRes::time() * 1000));
			my %states;
			my @n = ref $names eq 'ARRAY' ? @$names : (); splice @n, 20 if @n > 20;
			for my $n (@n) {
				my $c = defined $n && !ref $n && !Plugins::MallardHelper::JS::isNum($n) ? Plugins::MallardHelper::Search::artistKey($n) : '';
				next unless defined $c && length $c;
				$states{$n} = (grep { $_->{canon} eq $c } @{ $t->{more} }) ? 'more' : (grep { $_->{canon} eq $c } @{ $t->{never} }) ? 'never' : 'none';
			}
			$cb->({ tune => { window => 0 + $t->{window}, adventure => 0 + $t->{adventure}, genres => $t->{genres}, decades => $t->{decades},
				more => [ map { $_->{name} } @{ $t->{more} } ], never => [ map { $_->{name} } @{ $t->{never} } ] }, states => \%states,
				genres => $l->{genres}, decades => $l->{decades}, windows => [ @Plugins::MallardHelper::SmartTune::WINDOW_LABELS ], adventures => [ @Plugins::MallardHelper::SmartTune::ADVENTURE_LABELS ] });
		});
	});
}

sub _tune {
	my ($q, $done) = @_;
	my $raw = _q($q->{names});
	my $names;
	if (Plugins::MallardHelper::JS::truthy($raw)) { $names = eval { JSON::XS->new->allow_nonref->decode(Plugins::MallardHelper::JS::str($raw)) }; return $done->(400, { error => 'names must be a JSON list' }) if $@ }
	_view($names, sub { $done->(200, shift) });
}

# Saved, then today's picks rebuilt — a Tune change adds nothing.
sub _apply {
	my ($t, $names, $done) = @_;
	Plugins::MallardHelper::ApiSettings::_save({ smartPicksTune => $t }, $done) or return;
	my $r = Plugins::MallardHelper::SmartBuild::rebuild(1);
	my $b = ${ $r->{building} };
	_view($names, sub { $done->(200, { %{ shift() }, ok => \1, rebuilding => ($b ? \1 : \0), note => ($b ? undef : "Saved. Smart Picks is switched off, so nothing is rebuilt until it is on.") }) });
}
sub _tuneErr { my $e = shift; ref $e eq 'HASH' ? $e->{message} : "$e" }

sub _setTune {
	my ($q, $done) = @_;
	my $raw = Plugins::MallardHelper::JS::truthy($q->{tune}) ? $q->{tune} : {};
	my $t = eval { Plugins::MallardHelper::SmartTune::parse($raw) };
	return $done->(400, { error => _tuneErr($@) }) unless $t;
	_apply($t, undef, $done);
}

sub _tuneArtist {
	my ($q, $done) = @_;
	my $s = sub { my $v = shift; Plugins::MallardHelper::JS::truthy($v) ? Plugins::MallardHelper::JS::str($v) : '' };
	my $t = eval { Plugins::MallardHelper::SmartTune::withArtist(Plugins::MallardHelper::SmartBuild::tune(), $s->($q->{name}), $s->($q->{as})) };
	return $done->(400, { error => _tuneErr($@) }) unless $t;
	_apply($t, $q->{names}, $done);
}

# A pick's own album page.
sub _album {
	my ($q, $done) = @_;
	my $pid = _player();
	return $done->(503, { error => 'No player available' }) unless length $pid;
	my $s = sub { my $v = _q(shift); Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::truthy($v) ? Plugins::MallardHelper::JS::str($v) : '') };
	my ($artist, $album) = ($s->($q->{artist}), $s->($q->{album}));
	my $sv = _q($q->{service}); my $service = Plugins::MallardHelper::JS::truthy($sv) ? Plugins::MallardHelper::JS::str($sv) : 'qobuz';
	return $done->(400, { error => 'artist and album required' }) unless length $artist && length $album;
	Plugins::MallardHelper::SmartSources::find($pid, $artist, $album, $service, sub {
		my ($hit, $err) = @_;
		return $done->(500, { error => $err }) if !$hit && defined $err;
		my $row = $hit && $hit->{row};
		return $done->(404, { error => "Couldn\x{2019}t find that album on " . ($service eq 'tidal' ? 'TIDAL' : $service eq 'qobuz' ? 'Qobuz' : $service) . ' any more' }) unless $row && ($row->{play} || $row->{go});
		return $done->(200, { app => $row }) unless $hit->{service} eq 'qobuz';
		Plugins::MallardHelper::Index::ready(sub {
			my $ix = shift;
			my $byName = sub { $ix ? Plugins::MallardHelper::Browse::findRecordByName($ix, @_) : undef };
			$done->(200, { album => { kind => 'album', token => Plugins::MallardHelper::ApiQobuz::put($row->{play}, $row->{add}, $row->{favItemId}), title => $row->{title}, subtitle => $row->{artist},
				source => 'qobuz', image_key => Plugins::MallardHelper::ApiQobuz::imageKey($row->{image}), can_queue => ($row->{add} ? \1 : \0), can_favorite => (defined $row->{favItemId} ? \1 : \0),
				%{ Plugins::MallardHelper::QobuzMenu::inLibrary($row->{title}, $row->{artist}, $byName) } } });
		});
	});
}

sub _play {
	my ($q, $done) = @_;
	my $p = Plugins::MallardHelper::SmartSources::pickOf($q);
	my $kind = defined $q->{kind} && !ref $q->{kind} && $q->{kind} eq 'queue' ? 'queue' : 'play_now';
	return $done->(400, { error => 'artist and album required' }) unless length $p->{artist} && length $p->{album};
	my ($pid, $zone) = (_player(), _player($q->{zone_or_output_id}));
	return $done->(503, { error => 'No player available' }) unless length $pid;
	my $ok = sub { $done->(200, { ok => \1, artist => $p->{artist}, album => $p->{album}, kind => $kind, service => shift }) };
	Plugins::MallardHelper::SmartSources::byId($pid, $p, sub {
		my $id = shift;
		my $menus = sub {
			Plugins::MallardHelper::SmartSources::find($pid, $p->{artist}, $p->{album}, $p->{service}, sub {
				my ($hit, $err) = @_;
				return _fail($done, $p->{service}) if !$hit && defined $err;
				my $action = $hit && ($kind eq 'queue' ? ($hit->{row}{add} || $hit->{row}{play}) : $hit->{row}{play});
				return $done->(404, { error => _gone($p->{service}) }) unless $hit && $action;
				if ($hit->{service} eq 'qobuz') {
					return Plugins::MallardHelper::ApiQobuz::run(Slim::Player::Client::getClient($zone), $action, sub { $_[0] ? $ok->('qobuz') : _fail($done, 'qobuz') });
				}
				my $act = Plugins::MallardHelper::ApiApps::_lookup($action) or return _fail($done, $hit->{service}, 410, "That menu has expired \x{2014} open it again");
				Plugins::MallardHelper::ApiApps::run($act, $zone, 0, Plugins::MallardHelper::Apps::DEFAULT_COUNT, sub { my ($v, $status, $e) = @_; $v ? $ok->($hit->{service}) : _fail($done, $hit->{service}, $status, $e) });
			});
		};
		return $menus->() unless defined $id;
		Plugins::MallardHelper::SmartSources::helperPlay($p->{service}, $id, $kind eq 'queue' ? 'add' : 'play', $zone, sub { shift ? $ok->($p->{service}) : $menus->() });
	});
}

sub _add {
	my ($q, $done) = @_;
	my $p = Plugins::MallardHelper::SmartSources::pickOf($q);
	return $done->(400, { error => 'artist and album required' }) unless length $p->{artist} && length $p->{album};
	my $pid = _player();
	return $done->(503, { error => 'No player available' }) unless length $pid;
	my $ok = sub { my $s = shift; $done->(200, { ok => \1, artist => $p->{artist}, album => $p->{album}, service => $s, said => 'Added to your ' . _name($s) . ' library' }) };
	Plugins::MallardHelper::SmartSources::byId($pid, $p, sub {
		my $id = shift;
		my $menus = sub {
			Plugins::MallardHelper::SmartSources::find($pid, $p->{artist}, $p->{album}, $p->{service}, sub {
				my ($hit, $err) = @_;
				return _fail($done, $p->{service}) if !$hit && defined $err;
				return $done->(404, { error => _gone($p->{service}) }) unless $hit;
				Plugins::MallardHelper::SmartSources::keep($pid, $hit, sub { my ($status, $e) = @_; return _fail($done, $p->{service}, $status, $e) if $status || defined $e; $ok->($hit->{service}) });
			});
		};
		return $menus->() unless defined $id;
		Plugins::MallardHelper::SmartSources::helperKeep($p->{service}, $id, $pid, sub { shift ? $ok->($p->{service}) : $menus->() });
	});
}

sub _later {
	my ($q, $done) = @_;
	my $p = Plugins::MallardHelper::SmartSources::pickOf($q);
	my $list = defined $q->{list} && !ref $q->{list} && $q->{list} eq 'wishlist' ? 'wishlist' : 'later';
	return $done->(400, { error => 'artist and album required' }) unless length $p->{artist} && length $p->{album};
	Plugins::MallardHelper::SmartSources::later($p, $list, sub {
		my ($status, $e) = @_;
		return _fail($done, 'Listen Later', $status, $e) if $status || defined $e;
		$done->(200, { ok => \1, list => $list, said => 'Added to ' . ($list eq 'wishlist' ? 'Wish List' : 'Listen Later') });
	});
}

1;
