package Plugins::MallardHelper::ApiApps;

# EVERY LYRION PLUGIN'S MENUS, SERVED BY LYRION (bug-list item 70, Step 3): the engine half of lib/apps.js, in the
# server's shapes:
#   GET  /mallard/api/apps?zone=&refresh=1           the apps and radio Lyrion offers, each with a root token
#   GET  /mallard/api/apps/browse?token=&start=&count=&zone=   a menu, as the apps draw it
#   POST /mallard/api/apps/act    { token, zone_or_output_id }   a row's action run (a menu, or what came of it)
#   POST /mallard/api/apps/search { token, term, start, count, zone_or_output_id }
# THE CLIENT HOLDS ONLY OPAQUE TOKENS: each row's actions are kept here, thirty minutes (under Lyrion's own menu cache);
# a command is run only for an app tag Lyrion advertised (Apps.pm allowedCommand). The library album a streaming row is
# comes from the plugin's index; the per-plugin hooks (Listen Later, Listening History, Pitchfork Reviews, ListenBrainz
# Fresh Releases) are MppHooks.pm's.

use strict;
use Digest::MD5 ();
use Time::HiRes ();
use Plugins::MallardHelper::AppAlbums;
use Plugins::MallardHelper::Apps;
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::Browse;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::MppHooks;
use Plugins::MallardHelper::OnlineRescan;

use constant TOKEN_TTL => 30 * 60;
use constant TOKEN_CAP => 20000;
use constant LIST_TTL => 5 * 60;
use constant UNAVAILABLE => "The plugin didn\x{2019}t answer \x{2014} it may need signing in, or may not work with this player";

my (%tokens, $count, %appTags, $listCache);
my $log;

sub init { $log = shift }
sub routes { ('apps' => \&_list, 'apps/browse' => \&_browse) }
sub posts { ('apps/act' => \&_act, 'apps/search' => \&_search) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _int { my ($v, $d) = @_; my ($n) = Plugins::MallardHelper::JS::str(_q($v) // '') =~ /^$Plugins::MallardHelper::JS::WS*([+-]?[0-9]+)/; defined $n && $n != 0 ? 0 + $n : $d }   # parseInt(v) || d

# --- tokens ---

sub mint {
	my $act = shift;
	my $t = Digest::MD5::md5_base64(join '|', ++$count, Time::HiRes::time(), rand(), $$);
	$t =~ tr{+/}{-_};
	$t = substr($t, 0, 16);
	$tokens{$t} = { act => $act, at => time() };
	_sweep() if keys(%tokens) > TOKEN_CAP || $count % 500 == 0;
	return $t;
}
sub _sweep {
	my $cut = time() - TOKEN_TTL;
	delete $tokens{$_} for grep { $tokens{$_}{at} < $cut } keys %tokens;
	if (keys(%tokens) > TOKEN_CAP) { my @old = sort { $tokens{$a}{at} <=> $tokens{$b}{at} } keys %tokens; delete @tokens{ @old[0 .. $#old - TOKEN_CAP] } }
}
sub _lookup {
	my $token = Plugins::MallardHelper::JS::str(_q(shift) // '');
	my $e = $tokens{$token};
	if ($e && $e->{at} < time() - TOKEN_TTL) { delete $tokens{$token}; $e = undef }
	return $e && $e->{act};
}

# --- the player a call runs for: the one named, if Lyrion has it, else the first ---

sub player {
	my $zone = shift;
	my @ids = map { $_->id } Slim::Player::Client::clients();
	my $z = defined $zone ? Plugins::MallardHelper::JS::str($zone) : '';
	return length $z && grep({ $_ eq $z } @ids) ? $z : ($ids[0] // '');
}
sub _client { my $id = shift; length $id ? Slim::Player::Client::getClient($id) : undef }

# --- the apps list ---

# The apps and radio, each with its go action (kept five minutes per player; none: asked again).
sub list {
	my ($pid, $force, $cb) = @_;
	return $cb->($listCache->{value}) if !$force && $listCache && $listCache->{player} eq $pid && time() - $listCache->{at} < LIST_TTL;
	my $client = _client($pid);
	my $radios = sub {
		my $r = shift;
		Plugins::MallardHelper::Ask::ask($client, ['radios', 0, 200, 'menu:radio'], sub {
			my $radio = shift;
			my %tags;
			my $shape = sub {
				my ($resp, $kind) = @_;
				return [] unless ref $resp eq 'HASH';
				[ grep { $_ } map {
					my $it = $_;
					my $go = Plugins::MallardHelper::Apps::buildAction($resp->{base}, $it, 'go');
					$go && Plugins::MallardHelper::Apps::isBrowse($go) ? do {
						$tags{ $go->{cmd}[0] } = 1;
						my $t = Plugins::MallardHelper::JS::truthy($it->{text}) ? $it->{text} : Plugins::MallardHelper::JS::truthy($it->{name}) ? $it->{name} : $go->{cmd}[0];
						+{ tag => $go->{cmd}[0], kind => $kind, name => (split /\n/, Plugins::MallardHelper::JS::str($t), 2)[0] // '', %{ Plugins::MallardHelper::Apps::rowImage($it) }, go => $go };
					} : undef;
				} @{ ref $resp->{item_loop} eq 'ARRAY' ? $resp->{item_loop} : [] } ];
			};
			my $value = { apps => $shape->($r, 'app'), radio => $shape->($radio, 'radio') };
			%appTags = %tags;
			$listCache = { at => time(), player => $pid, value => $value } if @{ $value->{apps} } || @{ $value->{radio} };
			$cb->($value);
		});
	};
	my $fallback = sub { Plugins::MallardHelper::Ask::ask(undef, ['apps', 0, 200, 'menu:1'], sub { $radios->(shift) }) };
	return $fallback->() unless $client;   # each plugin's condition() applies only with a player
	Plugins::MallardHelper::Ask::ask($client, ['myapps', 'items', 0, 200, 'menu:1'], sub {
		my $r = shift;
		$r && ref $r->{item_loop} eq 'ARRAY' && @{ $r->{item_loop} } ? $radios->($r) : $fallback->();
	});
}

sub _public {
	my $e = shift;
	return { tag => $e->{tag}, kind => $e->{kind}, name => $e->{name}, image_key => $e->{image_key} || undef, image_path => $e->{image_path} || undef,
		glyph => (Plugins::MallardHelper::AppAlbums::glyphPath($e->{image_path}) ? \1 : \0), go => mint($e->{go}) };
}

# --- running an action ---

# [act] run: a browse answers { menu }; anything else runs and answers { ok, next_window, message }. [cb]->(answer) or
# [cb]->(undef, status, error, expired).
sub run {
	my ($act, $pid, $start, $count, $cb) = @_;
	my $go = sub {
		unless (Plugins::MallardHelper::Apps::allowedCommand($act->{cmd}, \%appTags)) {
			$log->warn('mallard apps: refused command ' . join(' ', @{ $act->{cmd} }[0, 1])) if $log;
			return $cb->(undef, 403, "That action isn't available");
		}
		my $tag = $act->{cmd}[0];
		Plugins::MallardHelper::OnlineRescan::looked() if $tag =~ /^(?:qobuz|tidal)(?:_|\z)/;   # added in their own app? (item 188)
		# a plugin's own reshaping (the MPP's, per plugin: Listen Later's lists as folders): what to send, its answer redrawn
		my $hook = Plugins::MallardHelper::MppHooks::reshape($tag, $act, $start, $count);
		my $words = $hook ? Plugins::MallardHelper::Apps::commandWords($hook->{send}, $hook->{start}, $hook->{count}) : Plugins::MallardHelper::Apps::commandWords($act, $start, $count);
		Plugins::MallardHelper::Ask::ask(_client($pid), $words, sub {
			my ($raw, $err) = @_;
			return $cb->(undef, 503, UNAVAILABLE, undef, 1) unless $raw;
			my $r = $hook ? $hook->{after}->($raw) : $raw;
			my $quiet = $Plugins::MallardHelper::Apps::REVIEW_TEXT_TAGS{$tag} ? 1 : 0;
			my $finish = sub {
				my $r = shift;
				if ((Plugins::MallardHelper::Apps::isBrowse($act) && !Plugins::MallardHelper::JS::truthy($act->{run})) || Plugins::MallardHelper::JS::truthy($act->{menu})) {
					# the library album a row is needs the index: waited for (built on first use), as the server's is always there
					return Plugins::MallardHelper::Index::ready(sub {
						$cb->({ menu => Plugins::MallardHelper::AppAlbums::withService(Plugins::MallardHelper::Apps::shapeMenu($r, \&mint, $quiet, _albumOf($tag, shift)), $tag) });
					});
				}
				$cb->(Plugins::MallardHelper::Apps::actAnswer($r, $act, $quiet));
			};
			return $finish->($r) unless $hook && $hook->{more};
			# a hook's second look (LBF's playlist covers: each playlist's own page read, item 75; lib/apps.js run)
			my $base = ref $r eq 'HASH' && ref $r->{base} eq 'HASH' ? $r->{base} : {};
			my $peek = sub {
				my ($item, $n, $done) = @_;
				my $g = Plugins::MallardHelper::Apps::buildAction($base, $item, 'go');
				return $done->(undef) unless $g && Plugins::MallardHelper::Apps::isBrowse($g) && Plugins::MallardHelper::Apps::allowedCommand($g->{cmd}, \%appTags);
				Plugins::MallardHelper::Ask::ask(_client($pid), Plugins::MallardHelper::Apps::commandWords($g, 0, $n), sub { $done->(shift) });
			};
			$hook->{more}->($r, $peek, $finish, _client($pid));   # the player: its account (Listen Later's covers, item 124)
		});
	};
	return $go->() if %appTags;
	list($pid, 0, sub { $go->() });
}

# A token's page read for the server's own screens (lib/apps.js browse): [cb]->(menu) or [cb]->(undef) (expired, no answer).
sub browse {
	my ($token, $pid, $start, $count, $cb) = @_;
	my $act = _lookup($token) or return $cb->(undef);
	run($act, $pid, $start, $count, sub { my $v = shift; $cb->($v ? $v->{menu} : undef) });
}

# The library album a row is (the MPP's per-plugin finders over the plugin's index [ix]).
sub _albumOf {
	my ($tag, $ix) = @_;
	return undef unless $ix;
	my $h = Plugins::MallardHelper::MppHooks::hooks(sub { $ix->{records} }, sub { Plugins::MallardHelper::Browse::findAlbumByName($ix, @_) });
	return sub { $h->{albumFor}->($tag, shift) };
}

# --- the routes ---

sub _answer {
	my $done = shift;
	return sub {
		my ($v, $status, $error, $expired, $unavailable) = @_;
		return $done->(200, $v) if $v;
		$done->($status, $unavailable ? { error => $error, unavailable => \1 } : { error => $error, expired => ($expired ? \1 : \0) });
	};
}

sub _list {
	my ($q, $done) = @_;
	list(player(_q($q->{zone})), (_q($q->{refresh}) // '') eq '1', sub { my $v = shift; $done->(200, { apps => [ map { _public($_) } @{ $v->{apps} } ], radio => [ map { _public($_) } @{ $v->{radio} } ] }) });
}

sub _expired { $_[0]->(undef, 410, "That menu has expired \x{2014} open it again", 1) }

sub _browse {
	my ($q, $done) = @_;
	my $cb = _answer($done);
	my $act = _lookup($q->{token}) or return _expired($cb);
	run($act, player(_q($q->{zone})), _int($q->{start}, 0), _int($q->{count}, 100), sub { my $v = shift; $v ? $cb->($v->{menu}) : $cb->(undef, @_) });
}

sub _act {
	my ($q, $done) = @_;
	my $cb = _answer($done);
	my $act = _lookup($q->{token}) or return _expired($cb);
	run($act, player(Plugins::MallardHelper::JS::truthy($q->{zone_or_output_id}) ? $q->{zone_or_output_id} : $q->{zone}), 0, Plugins::MallardHelper::Apps::DEFAULT_COUNT, $cb);
}

sub _search {
	my ($q, $done) = @_;
	my $term = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::truthy($q->{term}) ? Plugins::MallardHelper::JS::str($q->{term}) : '');
	return $done->(400, { error => 'term required' }) unless length $term;
	my $cb = _answer($done);
	my $act = _lookup($q->{token}) or return _expired($cb);
	return $cb->(undef, 400, "That row doesn't take a search") unless Plugins::MallardHelper::Apps::hasTaggedInput($act);
	run(Plugins::MallardHelper::Apps::withTerm($act, $term), player(Plugins::MallardHelper::JS::truthy($q->{zone_or_output_id}) ? $q->{zone_or_output_id} : $q->{zone}), _int($q->{start}, 0), _int($q->{count}, 100),
		sub { my $v = shift; $v ? $cb->($v->{menu}) : $cb->(undef, @_) });
}

1;
