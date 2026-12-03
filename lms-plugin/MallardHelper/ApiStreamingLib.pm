package Plugins::MallardHelper::ApiStreamingLib;

# A STREAMING ALBUM IN ITS SERVICE'S LIBRARY, SERVED BY LYRION (bug-list item 70, Step 3): a port of lib/streaminglib.js —
#   GET  /mallard/api/streaming/library?offset=|url=|token=|service=&title=&artist=   { service, name, in_library, can_change }
#   POST /mallard/api/streaming/library { …the same, add }                            changes it, then says it again
# By its id first (`mallard library`, ById.pm: the services' own code); else TIDAL through its collection (this plugin's
# `mallard favorites`) or `tidal_info`'s row, whose go's second word IS the state; Qobuz through its favourites list and
# its album menu's own Add/Remove row. A change made here is believed a minute over the service's own word (TIDAL's
# read-back lags). The album the page names: StreamingLib.pm (the pure half, held to the server's by the parity test).

use strict;
use Plugins::MallardHelper::ApiQobuz;
use Plugins::MallardHelper::Discography;
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::QobuzMenu;
use Plugins::MallardHelper::StreamingLib;

use constant HOLD => 60;
my (%held, $tidal, %ids);   # "service:id|key" → { on, at }; TIDAL's collection { at, ids }; a Qobuz row's found id { at, id }

sub routes { ('streaming/library' => sub { _answer(undef, @_) }) }
sub posts  { ('streaming/library' => sub { my ($b, $done) = @_; _answer(Plugins::MallardHelper::JS::truthy(ref $b eq 'HASH' ? $b->{add} : undef) ? 1 : 0, $b, $done) }) }

sub _player { my ($c) = Slim::Player::Client::clients(); $c }
sub _heldKey { my $a = shift; "$a->{service}:" . (defined $a->{id} ? $a->{id} : Plugins::MallardHelper::QobuzMenu::favKey($a->{title}, $a->{artist})) }

# By its id, the service's own answer ([set]: change it first), to [cb]: (in, 1), or () when it can't say.
sub _byId {
	my ($a, $client, $set, $cb) = @_;
	return $cb->() unless defined $a->{id};
	Plugins::MallardHelper::Ask::ask($client, ['mallard', 'library', "service:$a->{service}", "id:$a->{id}", (defined $set ? ('set:' . ($set ? 1 : 0)) : ())], sub {
		my $r = shift;
		return $cb->() unless $r && !defined $r->{error} && defined $r->{in_library};
		$cb->((Plugins::MallardHelper::JS::num($r->{in_library}) // 0) == 1 ? 1 : 0, 1);
	});
}

# TIDAL's collection's album ids (a minute), to [cb]: a set, or undef when it can't say.
sub _tidalIds {
	my ($client, $cb) = @_;
	return $cb->($tidal->{ids}) if $tidal && time() - $tidal->{at} < 60;
	Plugins::MallardHelper::Ask::ask($client, ['mallard', 'favorites', 'service:tidal'], sub {
		my $r = shift;
		return $cb->(undef) unless $r && defined $r->{count};
		$tidal = { at => time(), ids => { map { (Plugins::MallardHelper::JS::str($_->{id}) => 1) } @{ $r->{albums_loop} || [] } } };
		$cb->($tidal->{ids});
	});
}

# Whether [a] is in its service's library, to [cb]: 1, 0, or undef (not known); a failure as (undef, error).
sub inLibrary {
	my ($a, $client, $cb) = @_;
	my $h = $held{ _heldKey($a) };
	return $cb->($h->{on}) if $h && time() - $h->{at} < HOLD;
	_byId($a, $client, undef, sub {
		my ($in, $said) = @_;
		return $cb->($in) if $said;
		if ($a->{service} eq 'tidal') {
			return _tidalIds($client, sub {
				my $ids = shift;
				return $cb->($ids->{ $a->{id} } ? 1 : 0) if $ids;
				Plugins::MallardHelper::Ask::ask($client, ['tidal_info', 'items', 0, 10, 'type:album', "id:$a->{id}", 'menu:1'], sub {
					my ($r, $err) = @_;
					return $cb->(undef, $err) unless $r;
					my ($row) = grep { ref $_ eq 'HASH' && ref $_->{actions} eq 'HASH' && ref $_->{actions}{go} eq 'HASH' && ref $_->{actions}{go}{cmd} eq 'ARRAY'
						&& ($_->{actions}{go}{cmd}[0] // '') eq 'tidal_action' } @{ $r->{item_loop} || [] };
					my $word = $row ? Plugins::MallardHelper::JS::str($row->{actions}{go}{cmd}[1]) : '';
					$cb->($word eq 'remove' ? 1 : $word eq 'add' ? 0 : undef);
				});
			});
		}
		return $cb->(undef) unless length $a->{title};
		Plugins::MallardHelper::ApiQobuz::favourites(0, sub {
			my $f = shift;
			return $cb->(undef) unless $f->{read};   # never read whole yet: not known, never "not in it" (item 58)
			$cb->(((defined $a->{id} && $f->{ids}{ $a->{id} }) || exists $f->{byKey}{ Plugins::MallardHelper::QobuzMenu::favKey($a->{title}, $a->{artist}) }) ? 1 : 0);
		});
	});
}

# Put [a] in its library or take it out ([add]), to [cb]: () done, or (status, error).
sub change {
	my ($a, $client, $add, $cb) = @_;
	my $done = sub { $held{ _heldKey($a) } = { on => $add ? 1 : 0, at => time() }; Plugins::MallardHelper::OnlineRescan::changed(); $cb->() };   # Lyrion imports it (item 147)
	my $forget = sub { if ($a->{service} eq 'tidal') { $tidal = undef; Plugins::MallardHelper::SmartSources::forget() } else { Plugins::MallardHelper::ApiQobuz::forget() } };
	_byId($a, $client, $add, sub {
		my (undef, $said) = @_;
		if ($said) { $forget->(); return $done->() }   # its read-back can lag (TIDAL's): held a minute
		if ($a->{service} eq 'tidal') {
			return Plugins::MallardHelper::Ask::ask($client, ['tidal_action', $add ? 'add' : 'remove', 'type:album', "id:$a->{id}"], sub {
				my ($r, $err) = @_;
				return $cb->(503, $err) unless $r;
				$forget->(); $done->();
			});
		}
		my $toggle = sub {
			my $node = shift;
			return $cb->(404, "Qobuz didn't find that album") unless defined $node;
			Plugins::MallardHelper::ApiQobuz::toggle($client, $node, $add, sub { my ($ok, $err) = @_; return $cb->(503, $err) unless defined $ok; $forget->(); $done->() });
		};
		my $search = sub {
			return $toggle->(undef) unless length $a->{title} && length $a->{artist};
			Plugins::MallardHelper::ApiQobuz::searchAlbums($client, $a->{artist}, 20, sub {
				my $row = Plugins::MallardHelper::StreamingLib::qobuzMatch(shift, $a->{artist}, $a->{title});
				$toggle->($row ? $row->{favItemId} : undef);
			});
		};
		my $e = defined $a->{token} ? Plugins::MallardHelper::ApiQobuz::entry($a->{token}) : undef;
		return $toggle->($e->{favItemId}) if $e && defined $e->{favItemId};
		return $search->() if $add;
		Plugins::MallardHelper::ApiQobuz::favourites(1, sub {
			my $f = $_[0]{byKey}{ Plugins::MallardHelper::QobuzMenu::favKey($a->{title}, $a->{artist}) };
			$f && defined $f->{itemId} ? $toggle->($f->{itemId}) : $search->();
		});
	});
}

# A Qobuz search row has no id: found by this plugin's own Qobuz search (ById.pm; item 102), kept half an hour, put in
# [a]{id}; then [then]. A row with a token keeps the token's way unless [any] (the album page's facts, item 137).
sub findId {
	my ($a, $client, $then, $any) = @_;
	return $then->() unless $a->{service} eq 'qobuz' && !defined $a->{id} && ($any || !defined $a->{token}) && length $a->{title} && length $a->{artist};
	my $k = Plugins::MallardHelper::StreamingLib::_norm($a->{title}) . '|' . Plugins::MallardHelper::StreamingLib::_norm($a->{artist});
	my $kept = $ids{$k};
	if ($kept && time() - $kept->{at} < 1800) { $a->{id} = $kept->{id}; return $then->() }
	Plugins::MallardHelper::Ask::ask($client, ['mallard', 'search', 'service:qobuz', 'term:' . Plugins::MallardHelper::StreamingLib::qobuzTerm($a->{title}, $a->{artist}), 'count:20'], sub {
		my $r = shift;
		my $id = $r && defined $r->{count} ? Plugins::MallardHelper::StreamingLib::qobuzIdOf($r->{albums_loop} || [], $a->{title}, $a->{artist}) : undef;
		if (defined $id) { $a->{id} = $id; $ids{$k} = { at => time(), id => $id } }
		$then->();
	});
}

# Each of an album's [versions] (ApiDiscography) marked `in_service` (owner, 3 Dec, item 140: added from Versions, still
# "+" until Lyrion imported it): a library copy from Qobuz or TIDAL is in it; a service's own copy as that service's
# library says — Qobuz's favourites, TIDAL's collection (each one read, kept a minute), a change made here within the
# minute first (a service's read-back lags). Unknown is left out (the apps then go by kind). Then [cb].
sub mark {
	my ($versions, $cb) = @_;
	my @rows = grep { ref $_ eq 'HASH' } @{ $versions || [] };
	for (@rows) { $_->{in_service} = \1 if ($_->{kind} // '') eq 'library' && ($_->{source} // '') =~ /^(?:qobuz|tidal)\z/ }
	my @svc = grep { ($_->{kind} // '') eq 'service' && ref $_->{row} eq 'HASH' && ($_->{source} // '') =~ /^(?:qobuz|tidal)\z/ } @rows;
	return $cb->() unless @svc;
	my $client = _player() or return $cb->();
	my $nameOf = sub { my $r = $_[0]{row}; { service => $_[0]{source}, title => Plugins::MallardHelper::JS::str($r->{title} // ''),
		artist => Plugins::MallardHelper::StreamingLib::rowArtist(Plugins::MallardHelper::JS::str($r->{subtitle} // '')),
		id => (length(Plugins::MallardHelper::Discography::albumIdOf($r->{url})) ? Plugins::MallardHelper::Discography::albumIdOf($r->{url}) : undef) } };
	my $set = sub { my ($v, $on) = @_; $v->{in_service} = $on ? \1 : \0 if defined $on };
	my $tidalRows = sub {
		my @t = grep { $_->{source} eq 'tidal' } @svc;
		return $cb->() unless @t;
		_tidalIds($client, sub {
			my $ids = shift;
			for my $v (@t) { my $a = $nameOf->($v); my $h = $held{ _heldKey($a) };
				$set->($v, $h && time() - $h->{at} < HOLD ? $h->{on} : ($ids && defined $a->{id} ? ($ids->{ $a->{id} } ? 1 : 0) : undef)) }
			$cb->();
		});
	};
	my @q = grep { $_->{source} eq 'qobuz' } @svc;
	return $tidalRows->() unless @q;
	Plugins::MallardHelper::ApiQobuz::favourites(0, sub {
		my $f = shift || {};
		for my $v (@q) { my $a = $nameOf->($v); my $h = $held{ _heldKey($a) };
			$set->($v, $h && time() - $h->{at} < HOLD ? $h->{on} : !$f->{read} ? undef
				: ((defined $a->{id} && $f->{ids}{ $a->{id} }) || exists $f->{byKey}{ Plugins::MallardHelper::QobuzMenu::favKey($a->{title}, $a->{artist}) }) ? 1 : 0) }
		$tidalRows->();
	});
}

sub player { _player() }

sub _answer {
	my ($add, $q, $done) = @_;
	my %q = map { my $v = $q->{$_}; ($_ => ref $v eq 'ARRAY' ? $v->[0] : $v) } keys %{ ref $q eq 'HASH' ? $q : {} };
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $a = Plugins::MallardHelper::StreamingLib::identify(\%q, sub { $ix && $ix->{byOffset}{ $_[0] } });
		return $done->(200, { service => undef, in_library => undef, can_change => \0 }) unless $a;
		my %base = (service => $a->{service}, name => $Plugins::MallardHelper::StreamingLib::NAMES{ $a->{service} });
		my $client = _player() or return $done->(200, { %base, in_library => undef, can_change => \0, error => 'No player connected' });
		my $fail = sub { my ($status, $err) = @_;
			$done->($status && $status < 500 ? $status : 503, { %base, error => $status && $status < 500 ? $err : "$base{name} didn\x{2019}t answer", in_library => undef }) };
		my $withId = sub { findId($a, $client, shift) };
		my $say = sub {
			inLibrary($a, $client, sub {
				my ($in, $err) = @_;
				return $fail->(503, $err) if !defined $in && defined $err;
				$done->(200, { %base, in_library => (defined $in ? ($in ? \1 : \0) : undef), can_change => \1, (defined $add ? (ok => \1) : ()) });
			});
		};
		$withId->(sub {
			return $say->() unless defined $add;
			change($a, $client, $add, sub { my ($status, $err) = @_; defined $status ? $fail->($status, $err) : $say->() });
		});
	});
}

1;
