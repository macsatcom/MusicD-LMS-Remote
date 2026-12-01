package Plugins::MallardHelper::QobuzDebug;

# THE QOBUZ PLUGIN'S RAW MENUS, FOR A DIAGNOSIS (bug-list item 70, Step 5) — index.js /api/qobuz/debug:
#   GET /mallard/api/qobuz/debug?q=radiohead   the root, the Search node's prompt, the search run, the albums category,
#        the first album's tracks — each as Lyrion answered — and what the plugin's own readers make of them.
# It echoes plugin payloads and player ids, so it answers only while diagnostics are on (the server: while it logs at
# debug, which the same switch turns on); otherwise 404, as the server's.

use strict;
use utf8;
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::QobuzMenu;

sub routes { ('qobuz/debug' => \&_debug) }

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _h { my $v = shift; ref $v eq 'HASH' ? $v : {} }
sub _loop { my $r = shift; ref $r eq 'HASH' && ref $r->{item_loop} eq 'ARRAY' ? $r->{item_loop} : [] }
sub _label { my $it = shift; Plugins::MallardHelper::JS::str(_t($it->{text}) ? $it->{text} : _t($it->{name}) ? $it->{name} : _t($it->{title}) ? $it->{title} : '') }

sub _debug {
	my ($q, $done) = @_;
	return $done->(404, { error => 'not found' }) unless Plugins::MallardHelper::ApiDiagnostics::on();
	my $term = $q->{q}; $term = $term->[0] if ref $term eq 'ARRAY';
	$term = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::str(_t($term) ? $term : 'radiohead'));
	my @clients = grep { $_ } Slim::Player::Client::clients();
	my $player = @clients ? $clients[0] : undef;
	my $out = { version => Plugins::MallardHelper::Plugin::VERSION(), player => ($player ? $player->id : undef),
		players => [ map { +{ id => $_->id, name => $_->name } } @clients ], q => $term };
	return $done->(200, { %$out, error => 'no player available (qobuz commands need a player id)' }) unless $player;
	my @steps;
	my $call = sub { my ($label, $cmd, $then) = @_; Plugins::MallardHelper::Ask::ask($player, $cmd, sub { my ($r, $err) = @_; $out->{$label} = $r || { error => $err }; $then->() }) };
	my $parsed = sub {
		Plugins::MallardHelper::ApiQobuz::searchAlbums($player, $term, 6, sub {
			$out->{parsedSearch} = shift;
			Plugins::MallardHelper::ApiQobuz::favouriteAlbums($player, sub { my $f = shift; $out->{parsedFavorites} = defined $f ? $f : { error => 'Qobuz did not answer' }; $done->(200, $out) });
		});
	};
	$call->('root', ['qobuz', 'items', '0', '50', 'menu:1'], sub {
		my $rootBase = _h(_h($out->{root})->{base});
		my $goParams = sub { my $it = shift; my $go = _h($it->{actions})->{go} || _h($rootBase->{actions})->{go}; _h(_h($go)->{params}) };
		my ($node) = grep { ($_->{type} // '') eq 'search' || _label($_) =~ /search/i } grep { ref $_ eq 'HASH' } @{ _loop($out->{root}) };
		my $id = $node ? (defined $goParams->($node)->{item_id} ? '' . $goParams->($node)->{item_id} : defined $node->{id} ? '' . $node->{id} : undef) : undef;
		$out->{searchNodeId} = $id;
		return $parsed->() unless defined $id;
		$call->('searchPrompt', ['qobuz', 'items', '0', '10', "item_id:$id", 'menu:1'], sub {
			my $base = _h(_h($out->{searchPrompt})->{base});
			my ($inp) = grep { my $go = _h($_->{actions})->{go} || _h($base->{actions})->{go}; $go && _h($go->{params})->{search} && "$go->{params}{search}" =~ /TAGGEDINPUT/i } grep { ref $_ eq 'HASH' } @{ _loop($out->{searchPrompt}) };
			return $parsed->() unless $inp;
			my %p = (%{ _h(_h(_h($base->{actions})->{go})->{params}) }, %{ _h(_h(_h($inp->{actions})->{go})->{params}) }, search => $term);
			delete $p{menu};
			$call->('searchResults', ['qobuz', 'items', '0', '10', (map { "$_:" . Plugins::MallardHelper::JS::str($p{$_}) } sort keys %p), 'menu:1'], sub {
				my ($cat) = grep { _label($_) =~ /\b(album|release)/i || Plugins::MallardHelper::JS::str($_->{icon} // '') =~ /albums\.png/i } grep { ref $_ eq 'HASH' } @{ _loop($out->{searchResults}) };
				my $catId = $cat ? _h(_h(_h($cat->{actions})->{go})->{params})->{item_id} : undef;
				return $parsed->() unless defined $catId;
				$call->('albumRows', ['qobuz', 'items', '0', '10', "item_id:$catId", 'menu:1'], sub {
					my ($a0) = grep { ref $_ eq 'HASH' && ($_->{type} // '') eq 'playlist' } @{ _loop($out->{albumRows}) };
					my $aId = $a0 ? _h($a0->{params})->{item_id} : undef;
					return $parsed->() unless defined $aId;
					$call->('albumTracks', ['qobuz', 'items', '0', '20', "item_id:$aId", 'menu:1'], sub {
						$out->{parsedAlbumTracks} = Plugins::MallardHelper::QobuzMenu::albumTracks($out->{albumTracks});
						$parsed->();
					});
				});
			});
		});
	});
}

1;
